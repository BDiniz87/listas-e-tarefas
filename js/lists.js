import { db } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';

import { listenToCurrentListItems } from './items.js';
import { renderListMembers, clearMembers } from './members.js';

import {
    collection,
    addDoc,
    updateDoc,
    doc,
    query,
    where,
    onSnapshot,
    serverTimestamp,
    getDocsFromServer,
    writeBatch
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Elementos da interface.
const emptyState = document.getElementById('empty-state');
const listContent = document.getElementById('list-content');
const listSelect = document.getElementById('list-select');

const createFirstListBtn = document.getElementById('create-first-list-btn');
const newListBtn = document.getElementById('new-list-btn');
const editListBtn = document.getElementById('edit-list-btn');
const deleteListBtn = document.getElementById('delete-list-btn');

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

    state.unsubscribeLists = onSnapshot(q, (snapshot) => {

        state.cachedLists = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        }));

        renderLists();

    }, (error) => {
        state.unsubscribeLists = null;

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

    // Preserva a seleção atual, caso a lista ainda exista.
    if (!state.cachedLists.some(
        list => list.id === state.currentListId
    )) {
        state.currentListId = state.cachedLists[0].id;
    }

    listSelect.value = state.currentListId;

    updateCurrentList();
}

// Cria uma nova lista.
async function createNewList() {
    if (!state.currentUser) return;

    const listName = prompt(
        "Digite o nome da nova lista (ex: Mercado, Casa, Trabalho):"
    );

    if (!listName || !listName.trim()) return;

    try {
        const newListRef = await addDoc(collection(db, "lists"), {
            title: listName.trim(),
            createdBy: state.currentUser.uid,
            members: [state.currentUser.email.toLowerCase()],
            createdAt: serverTimestamp()
        });

        state.currentListId = newListRef.id;

        // Atualiza a seleção caso o listener já tenha recebido a lista.
        if (state.cachedLists.some(
            list => list.id === newListRef.id
        )) {
            renderLists();
        }

    } catch (error) {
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

    const newName = prompt(
        "Digite o novo nome para esta lista:",
        list.title
    );

    if (
        !newName ||
        !newName.trim() ||
        newName.trim() === list.title
    ) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            title: newName.trim()
        });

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

    const confirmDelete = confirm(
        `Deseja excluir a lista "${list.title}" e todas as suas tarefas?\n\n` +
        "Esta ação não pode ser desfeita."
    );

    if (!confirmDelete) return;

    deleteListBtn.disabled = true;

    try {
        // Busca as tarefas diretamente no servidor.
        const itemsQuery = query(
            collection(db, "items"),
            where("listId", "==", list.id)
        );

        const itemsSnapshot = await getDocsFromServer(itemsQuery);

        // Reserva uma operação do lote para excluir a lista.
        if (itemsSnapshot.size > 499) {
            alert(
                "Esta lista possui muitas tarefas. " +
                "Exclua algumas tarefas antes de continuar."
            );

            return;
        }

        // Cria um lote de operações atômicas.
        const batch = writeBatch(db);

        // Adiciona a exclusão de cada tarefa ao lote.
        itemsSnapshot.forEach(itemDoc => {
            batch.delete(itemDoc.ref);
        });

        // Adiciona a exclusão da própria lista.
        batch.delete(doc(db, "lists", list.id));

        // Executa todas as exclusões juntas.
        await batch.commit();

        // O listener atualizará a interface automaticamente.

    } catch (error) {
        handleError(
            error,
            "Não foi possível excluir a lista."
        );

    } finally {
        deleteListBtn.disabled = false;
    }
}