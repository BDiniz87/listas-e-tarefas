import { requireOnline } from './services/connection.js';
import { db } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';

import { listenToCurrentListItems } from './items.js';
import { renderListMembers, clearMembers } from './members.js';

import {
    collection,
    setDoc,
    updateDoc,
    doc,
    query,
    where,
    onSnapshot,
    serverTimestamp,
    getDocsFromServer,
    writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

import { showPrompt, showConfirm } from './components/modal.js';
import { showToast } from './components/toast.js';
import { preloadListsForOffline } from './services/offline.js';
import {
    updateConnectionMetadata
} from './services/connection.js';

// Elementos da interface.
const emptyState = document.getElementById('empty-state');
const listContent = document.getElementById('list-content');
const listSelect = document.getElementById('list-select');

const createFirstListBtn = document.getElementById('create-first-list-btn');
const newListBtn = document.getElementById('new-list-btn');
const editListBtn = document.getElementById('edit-list-btn');
const deleteListBtn = document.getElementById('delete-list-btn');
// Controla a seleção automática de uma lista recém-criada.
let pendingListSelection = null;

// Recupera a última lista utilizada pelo usuário.
function loadLastList() {
    const userId = state.currentUser?.uid;

    if (!userId) return null;

    try {
        return localStorage.getItem(
            `listas-tarefas:last-list:${userId}`
        );

    } catch (error) {
        console.warn(
            'Não foi possível recuperar a última lista.',
            error
        );

        return null;
    }
}

// Salva a última lista utilizada pelo usuário.
function saveLastList(listId) {
    const userId = state.currentUser?.uid;

    if (!userId) return;

    try {
        const key = `listas-tarefas:last-list:${userId}`;

        if (listId) {
            localStorage.setItem(key, listId);
        } else {
            localStorage.removeItem(key);
        }

    } catch (error) {
        console.warn(
            'Não foi possível salvar a última lista.',
            error
        );
    }
}

// Inicializa os eventos de gerenciamento de listas.
export function initLists() {
    createFirstListBtn.addEventListener('click', createNewList);
    newListBtn.addEventListener('click', createNewList);
    editListBtn.addEventListener('click', editCurrentList);
    deleteListBtn.addEventListener('click', deleteCurrentList);

    listSelect.addEventListener('change', (event) => {
        state.currentListId = event.target.value;

        updateCurrentList();
    });
    // Tenta preparar as listas quando a conexão retorna.
    window.addEventListener('online', () => {
        const confirmedLists = state.cachedLists.filter(
            list => !list.hasPendingWrites
        );

        void preloadListsForOffline(confirmedLists);
    });
}

// Retorna os dados da lista selecionada.
function getCurrentList() {
    return state.cachedLists.find(
        list => list.id === state.currentListId
    );
}

// Verifica se o usuário é proprietário da lista.
function isListOwner(list) {
    return Boolean(
        list &&
        state.currentUser &&
        list.createdBy === state.currentUser.uid
    );
}

// Atualiza as tarefas e os membros da lista selecionada.
function updateCurrentList() {
    saveLastList(state.currentListId);

    listenToCurrentListItems();
    renderListMembers(getCurrentList());
}

// Limpa a interface de listas.
export function clearLists() {
    listSelect.innerHTML = '';

    emptyState.classList.remove('hidden');
    listContent.classList.add('hidden');
}

// Monitora as listas do usuário autenticado.
export function listenToUserLists() {
    if (!state.currentUser) return;

    if (state.unsubscribeLists) {
        state.unsubscribeLists();
        state.unsubscribeLists = null;
    }

    const q = query(
        collection(db, "lists"),
        where(
            "members",
            "array-contains",
            state.currentUser.email.toLowerCase()
        )
    );
    state.unsubscribeLists = onSnapshot(
        q,
        { includeMetadataChanges: true },
        (snapshot) => {
        
            updateConnectionMetadata('lists', snapshot.metadata);

            state.cachedLists = snapshot.docs.map(docSnap => ({
                id: docSnap.id,
                ...docSnap.data(),
                hasPendingWrites: docSnap.metadata.hasPendingWrites
            }));

            renderLists();
        // Prepara as demais listas para utilização offline.
        if (!snapshot.metadata.fromCache) {

            const confirmedLists = state.cachedLists.filter(
                list => !list.hasPendingWrites
            );

            void preloadListsForOffline(confirmedLists);
        }

    }, (error) => {
        state.unsubscribeLists = null;

        updateConnectionMetadata('lists', {
            fromCache: true,
            hasPendingWrites: false
        });

        handleError(
            error,
            "Não foi possível carregar as listas."
        );
    });
}

// Atualiza o seletor de listas.
function renderLists() {
    listSelect.innerHTML = '';

    // Usuário sem listas.
    if (state.cachedLists.length === 0) {
        state.currentListId = null;

        listenToCurrentListItems();
        clearMembers();
        clearLists();

        return;
    }

    emptyState.classList.add('hidden');
    listContent.classList.remove('hidden');

    // Preenche o seletor.
    state.cachedLists.forEach(list => {
        const option = document.createElement('option');

        option.value = list.id;
        option.textContent = list.title;

        listSelect.appendChild(option);
    });

    // Seleciona automaticamente uma lista recém-criada,
    // assim que ela estiver disponível no cache local.
    if (pendingListSelection) {

        if (pendingListSelection.userId !== state.currentUser?.uid) {

            pendingListSelection = null;

        } else if (state.cachedLists.some(
            list => list.id === pendingListSelection.listId
        )) {

            state.currentListId = pendingListSelection.listId;
            pendingListSelection = null;
        }
    }

    // Verifica se a seleção atual continua disponível.
    const currentListExists = state.cachedLists.some(
        list => list.id === state.currentListId
    );

    if (!currentListExists) {

        // Recupera a última lista utilizada.
        const lastListId = loadLastList();

        // Verifica se o usuário ainda possui acesso.
        const lastListExists = state.cachedLists.some(
            list => list.id === lastListId
        );

        // Recupera a última lista ou seleciona a primeira.
        state.currentListId = lastListExists
            ? lastListId
            : state.cachedLists[0].id;
    }

    listSelect.value = state.currentListId;

    updateCurrentList();
}

// Cria uma nova lista.
async function createNewList() {
    if (!state.currentUser) return;

    const user = state.currentUser;

    const listName = await showPrompt({
        title: 'Nova lista',
        message: 'Crie uma lista para organizar suas tarefas.',
        label: 'Nome da lista',
        placeholder: 'Ex.: Compras do mês',
        confirmText: 'Criar lista'
    });

    if (!listName || state.currentUser?.uid !== user.uid) return;

    // Gera o identificador antes de gravar no Firestore.
    const newListRef = doc(collection(db, "lists"));

    // Solicita a seleção assim que a lista aparecer no cache.
    pendingListSelection = {
        listId: newListRef.id,
        userId: user.uid
    };

    try {

        await setDoc(newListRef, {
            title: listName.trim(),
            createdBy: user.uid,
            members: [user.email.toLowerCase()],
            createdAt: serverTimestamp()
        });

        if (state.currentUser?.uid !== user.uid) return;

        showToast('Lista criada com sucesso!', 'success');

    } catch (error) {

        // Cancela a seleção pendente em caso de falha.
        if (pendingListSelection?.listId === newListRef.id) {
            pendingListSelection = null;
        }

        if (state.currentUser?.uid !== user.uid) return;

        handleError(
            error,
            "Não foi possível criar a lista."
        );
    }
}

// Renomeia a lista selecionada.
async function editCurrentList() {
    const list = getCurrentList();

    if (!isListOwner(list)) return;

    const newName = await showPrompt({
        title: 'Renomear lista',
        message: 'Escolha um novo nome para sua lista.',
        label: 'Nome da lista',
        value: list.title,
        confirmText: 'Salvar alterações'
    });

    if (
        !newName ||
        newName === list.title ||
        !isListOwner(list)
    ) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            title: newName.trim()
        });

        showToast('Lista renomeada com sucesso!', 'success');

    } catch (error) {
        handleError(
            error,
            "Não foi possível renomear a lista."
        );
    }
}

// Exclui a lista e todas as tarefas encontradas.
async function deleteCurrentList() {
    const list = getCurrentList();

    if (!isListOwner(list)) return;
    if (!requireOnline()) return;

    const confirmed = await showConfirm({
        title: 'Excluir lista?',
        message: `A lista "${list.title}" e todas as suas tarefas serão excluídas permanentemente. Esta ação não pode ser desfeita.`,
        confirmText: 'Excluir lista',
        variant: 'danger'
    });

    if (!confirmed || !isListOwner(list)) return;
    if (!requireOnline()) return;

    deleteListBtn.disabled = true;

    try {
        const itemsQuery = query(
            collection(db, "items"),
            where("listId", "==", list.id)
        );

        const itemsSnapshot = await getDocsFromServer(itemsQuery);

        if (!requireOnline()) return;

        if (itemsSnapshot.size > 499) {
            showToast(
                'Esta lista possui muitas tarefas. Exclua algumas antes de continuar.',
                'warning',
                6000
            );

            return;
        }

        const batch = writeBatch(db);

        itemsSnapshot.forEach(itemDoc => {
            batch.delete(itemDoc.ref);
        });

        batch.delete(doc(db, "lists", list.id));

        await batch.commit();

        showToast('Lista excluída com sucesso!', 'success');

    } catch (error) {
        handleError(
            error,
            "Não foi possível excluir a lista."
        );

    } finally {
        deleteListBtn.disabled = false;
    }
}