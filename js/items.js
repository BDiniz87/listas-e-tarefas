import { db } from './services/firebase.js';
import { state } from './state.js';
import { escapeHtml, handleError } from './utils.js';
import { showPrompt, showConfirm } from './components/modal.js';
import { showToast } from './components/toast.js';
import {
    sortItems,
    isValidSort,
    loadSortPreference,
    saveSortPreference
} from './sorting.js';
import {
    collection,
    addDoc,
    deleteDoc,
    updateDoc,
    doc,
    query,
    where,
    onSnapshot,
    serverTimestamp,
    writeBatch,
    getDocsFromServer
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Elementos da interface.
const itemForm = document.getElementById('item-form');
const itemInput = document.getElementById('item-input');
const itemsList = document.getElementById('items-list');
const filterButtons = document.querySelectorAll('.filter-btn');
const sortSelect = document.getElementById('sort-select');

// Contadores dos filtros.
const countAll = document.getElementById('count-all');
const countPending = document.getElementById('count-pending');
const countCompleted = document.getElementById('count-completed');

// Elementos da barra de progresso.
const progressPercent = document.getElementById('progress-percent');
const progressTrack = document.getElementById('progress-track');
const progressFill = document.getElementById('progress-fill');
const progressDescription = document.getElementById('progress-description');

const completedActions = document.getElementById('completed-actions');
const clearCompletedBtn = document.getElementById('clear-completed-btn');
const clearCompletedLabel = document.getElementById('clear-completed-label');

// Inicializa os eventos das tarefas.
export function initItems() {
    itemForm.addEventListener('submit', addItem);

    clearCompletedBtn.addEventListener('click', clearCompletedItems);

    sortSelect.addEventListener('change', () => {

        const mode = sortSelect.value;

        if (!isValidSort(mode)) return;

        state.currentSort = mode;

        saveSortPreference(
            state.currentUser?.uid,
            mode
        );

        renderItems(state.cachedItems);
    });

    filterButtons.forEach(button => {
        button.addEventListener('click', () => {
            filterButtons.forEach(btn => {
                btn.classList.remove('active');
            });

            button.classList.add('active');

            state.currentFilter = button.getAttribute('data-filter');

            renderItems(state.cachedItems);
        });
    });
}

// Monitora as tarefas da lista selecionada.
export function listenToCurrentListItems() {

    // Recupera a preferência de ordenação do usuário.
    state.currentSort = loadSortPreference(
        state.currentUser?.uid
    );

    sortSelect.value = state.currentSort;

    // Evita reiniciar um listener que já está ativo.
    if (
        state.currentListId &&
        state.listeningListId === state.currentListId &&
        state.unsubscribeItems
    ) {
        return;
    }

    // Encerra o listener anterior.
    if (state.unsubscribeItems) {
        state.unsubscribeItems();
        state.unsubscribeItems = null;
    }

    state.cachedItems = [];
    updateListSummary();
    state.listeningListId = null;

    itemsList.innerHTML = '';

    if (!state.currentListId) return;

    const listId = state.currentListId;

    const q = query(
        collection(db, "items"),
        where("listId", "==", listId)
    );

    state.listeningListId = listId;

    state.unsubscribeItems = onSnapshot(q, (snapshot) => {

        // Ignora resultados de uma lista anterior.
        if (state.currentListId !== listId) return;

        state.cachedItems = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        }));

        renderItems(state.cachedItems);

    }, (error) => {
    if (state.listeningListId === listId) {
            state.unsubscribeItems = null;
            state.listeningListId = null;
            state.cachedItems = [];

            updateListSummary();

            itemsList.innerHTML = '';

            handleError(
                error,
                "Não foi possível carregar as tarefas."
            );
        }
    });
}

// Exibe as tarefas conforme o filtro selecionado.
function renderItems(items) {
    itemsList.innerHTML = '';

    updateListSummary();

    const filteredItems = items.filter(item => {
        if (state.currentFilter === 'pending') {
            return !item.completed;
        }

        if (state.currentFilter === 'completed') {
            return item.completed;
        }

        return true;
    });

    if (filteredItems.length === 0) {
        itemsList.innerHTML = `
            <li style="
                text-align: center;
                color: var(--text-secondary);
                padding: 12px;
                font-size: 0.9rem;
            ">
                Nenhum item encontrado nesta visualização.
            </li>
        `;

        return;
    }

    const sortedItems = sortItems(
        filteredItems,
        state.currentSort
    );

    sortedItems.forEach(item => {
        const li = document.createElement('li');

        li.className = `item-row ${item.completed ? 'completed' : ''}`;

        li.innerHTML = `
            <div class="item-left">
                <input
                    type="checkbox"
                    ${item.completed ? 'checked' : ''}
                    class="toggle-checkbox"
                >
                <span class="item-text">
                    ${escapeHtml(item.text)}
                </span>
            </div>

            <div class="item-actions">
                <button type="button" class="edit-item-btn"
                        title="Editar tarefa" aria-label="Editar tarefa">
                    <svg class="icon" viewBox="0 0 24 24" fill="none"
                         stroke="currentColor" stroke-width="1.8"
                         stroke-linecap="round" stroke-linejoin="round"
                         aria-hidden="true">
                        <path d="m14 5 5 5M4 20l5-1L20 8a2 2 0 0 0-4-4L5 15z"/>
                    </svg>
                </button>
                <button type="button" class="delete-btn"
                        title="Excluir tarefa" aria-label="Excluir tarefa"></button>
            </div>
        `;

        const checkbox = li.querySelector('.toggle-checkbox');
        const deleteBtn = li.querySelector('.delete-btn');
        const editBtn = li.querySelector('.edit-item-btn');

        checkbox.setAttribute('aria-label', `Concluir tarefa: ${item.text}`);
        editBtn.addEventListener('click', () => editItem(item.id));

        checkbox.addEventListener('change', () => {
            toggleItem(item.id, checkbox);
        });

        deleteBtn.addEventListener('click', () => {
            deleteItem(item.id);
        });

        itemsList.appendChild(li);
    });
}


// Adiciona uma nova tarefa.
async function addItem(event) {
    event.preventDefault();

    const text = itemInput.value.trim();

    if (
        !text ||
        !state.currentListId ||
        !state.currentUser
    ) return;

    const listId = state.currentListId;
    const user = state.currentUser;

    // Limpa imediatamente o campo.
    itemInput.value = '';

    // Mantém o foco para cadastrar outra tarefa.
    itemInput.focus();

    try {
        await addDoc(collection(db, "items"), {
            text: text,
            completed: false,
            listId: listId,
            createdBy: user.uid,
            authorName: user.displayName || "Usuário",
            createdAt: serverTimestamp()
        });

    } catch (error) {

        // Recupera o texto em caso de falha,
        // sem sobrescrever uma nova tarefa digitada.
        if (
            !itemInput.value &&
            state.currentListId === listId &&
            state.currentUser?.uid === user.uid
        ) {
            itemInput.value = text;
        }

        handleError(
            error,
            `Não foi possível salvar a tarefa "${text}".`
        );
    }
}

// Marca ou desmarca uma tarefa.
async function toggleItem(itemId, checkbox) {
    const isCompleted = checkbox.checked;

    checkbox.disabled = true;

    try {
        await updateDoc(doc(db, "items", itemId), {
            completed: isCompleted
        });

    } catch (error) {

        // Restaura o estado visual em caso de falha.
        checkbox.checked = !isCompleted;

        handleError(
            error,
            "Não foi possível atualizar a tarefa."
        );

    } finally {
        checkbox.disabled = false;
    }
}

// Edita somente o texto da tarefa, preservando os demais campos.
async function editItem(itemId) {
    const item = state.cachedItems.find(item => item.id === itemId);
    const listId = state.currentListId;
    const userId = state.currentUser?.uid;

    if (!item || !listId || !userId) return;

    const text = await showPrompt({
        title: 'Editar tarefa',
        message: 'Altere o texto da tarefa.',
        label: 'Tarefa',
        value: item.text,
        confirmText: 'Salvar alterações'
    });

    if (!text || text === item.text) return;

    if (
        state.currentListId !== listId ||
        state.currentUser?.uid !== userId
    ) return;

    const currentItem = state.cachedItems.find(
        item => item.id === itemId
    );

    if (!currentItem || currentItem.text !== item.text) {
        showToast(
            'A tarefa foi alterada ou removida. Abra novamente para editar.',
            'warning',
            6000
        );

        return;
    }

    try {
        await updateDoc(doc(db, "items", itemId), { text });

        if (state.currentUser?.uid === userId) {
            showToast(
                'Tarefa atualizada com sucesso!',
                'success'
            );
        }

    } catch (error) {
        handleError(
            error,
            'Não foi possível editar a tarefa.'
        );
    }
}

// Exclui uma tarefa.
async function deleteItem(itemId) {
    try {
        await deleteDoc(doc(db, "items", itemId));

    } catch (error) {
        handleError(
            error,
            "Não foi possível excluir a tarefa."
        );
    }
}

// Atualiza o resumo, o progresso e as ações da lista.
function updateListSummary() {
    const total = state.cachedItems.length;

    const completed = state.cachedItems.filter(
        item => item.completed
    ).length;

    const pending = total - completed;

    // Calcula o progresso, evitando divisão por zero.
    const percent = total > 0
        ? Math.round((completed / total) * 100)
        : 0;

    // Atualiza os contadores dos filtros.
    countAll.textContent = total;
    countPending.textContent = pending;
    countCompleted.textContent = completed;

    // Atualiza a barra de progresso.
    progressPercent.textContent = `${percent}%`;
    progressFill.style.width = `${percent}%`;

    progressTrack.setAttribute(
        'aria-valuenow',
        percent
    );

    progressDescription.textContent =
        `${completed} de ${total} tarefas concluídas`;

    // Controla a visibilidade do botão de limpeza.
    completedActions.classList.toggle(
        'hidden',
        completed === 0 || !state.currentListId
    );

    clearCompletedLabel.textContent =
        `Limpar concluídas (${completed})`;
}

// Exclui as tarefas concluídas da lista atual.
async function clearCompletedItems() {
    const listId = state.currentListId;
    const userId = state.currentUser?.uid;

    if (!listId || !userId || clearCompletedBtn.disabled) {
        return;
    }

    const completedItems = state.cachedItems.filter(
        item => item.completed
    );

    if (completedItems.length === 0) return;

    const confirmed = await showConfirm({
        title: 'Limpar tarefas concluídas?',
        message: `Serão excluídas ${completedItems.length} tarefas concluídas. As tarefas pendentes serão preservadas. Esta ação não pode ser desfeita.`,
        confirmText: 'Limpar concluídas',
        variant: 'danger'
    });

    if (
        !confirmed ||
        state.currentListId !== listId ||
        state.currentUser?.uid !== userId
    ) return;

    clearCompletedBtn.disabled = true;

    try {
        // Consulta os dados atualizados no servidor.
        const q = query(
            collection(db, "items"),
            where("listId", "==", listId),
            where("completed", "==", true)
        );

        const snapshot = await getDocsFromServer(q);

        if (
            state.currentListId !== listId ||
            state.currentUser?.uid !== userId
        ) return;

        // Considera apenas as tarefas apresentadas
        // ao usuário no momento da confirmação.
        const confirmedIds = new Set(
            completedItems.map(item => item.id)
        );

        const itemsToDelete = snapshot.docs.filter(
            item => confirmedIds.has(item.id)
        );

        if (itemsToDelete.length === 0) {
            showToast(
                'Nenhuma tarefa concluída para remover.',
                'info'
            );

            return;
        }

        if (itemsToDelete.length > 500) {
            showToast(
                'Há muitas tarefas concluídas. Exclua algumas individualmente antes de continuar.',
                'warning',
                6000
            );

            return;
        }

        // Executa a exclusão em lote.
        const batch = writeBatch(db);

        itemsToDelete.forEach(item => {
            batch.delete(item.ref);
        });

        await batch.commit();

        const count = itemsToDelete.length;

        showToast(
            count === 1
                ? '1 tarefa concluída removida.'
                : `${count} tarefas concluídas removidas.`,
            'success'
        );

    } catch (error) {
        handleError(
            error,
            'Não foi possível limpar as tarefas concluídas.'
        );

    } finally {
        clearCompletedBtn.disabled = false;
    }
}
