import { db } from './services/firebase.js';
import { state } from './state.js';
import { escapeHtml, handleError } from './utils.js';

import {
    collection,
    addDoc,
    deleteDoc,
    updateDoc,
    doc,
    query,
    where,
    onSnapshot,
    serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Elementos da interface.
const itemForm = document.getElementById('item-form');
const itemInput = document.getElementById('item-input');
const itemsList = document.getElementById('items-list');
const filterButtons = document.querySelectorAll('.filter-btn');

// Inicializa os eventos das tarefas.
export function initItems() {
    itemForm.addEventListener('submit', addItem);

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

        // Ordena as tarefas da mais recente para a mais antiga.
        state.cachedItems.sort((a, b) => {
            const timeA = a.createdAt
                ? a.createdAt.toMillis()
                : Date.now();

            const timeB = b.createdAt
                ? b.createdAt.toMillis()
                : Date.now();

            return timeB - timeA;
        });

        renderItems(state.cachedItems);

    }, (error) => {
        if (state.listeningListId === listId) {
            state.unsubscribeItems = null;
            state.listeningListId = null;
            state.cachedItems = [];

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

    filteredItems.forEach(item => {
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

            <button
                class="delete-btn"
                title="Excluir item"
            >
                🗑️
            </button>
        `;

        const checkbox = li.querySelector('.toggle-checkbox');
        const deleteBtn = li.querySelector('.delete-btn');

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