import { auth, googleProvider, db } from './firebase-config.js';

import {
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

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
    arrayUnion,
    arrayRemove
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');

const googleLoginBtn = document.getElementById('google-login-btn');
const logoutBtn = document.getElementById('logout-btn');

const userPhotoEl = document.getElementById('user-photo');
const userNameEl = document.getElementById('user-name');
const userEmailEl = document.getElementById('user-email');

const emptyState = document.getElementById('empty-state');
const listContent = document.getElementById('list-content');
const listSelect = document.getElementById('list-select');

const createFirstListBtn = document.getElementById('create-first-list-btn');
const newListBtn = document.getElementById('new-list-btn');
const editListBtn = document.getElementById('edit-list-btn');
const deleteListBtn = document.getElementById('delete-list-btn');

const itemForm = document.getElementById('item-form');
const itemInput = document.getElementById('item-input');
const itemsList = document.getElementById('items-list');
const filterButtons = document.querySelectorAll('.filter-btn');

const listMembersContainer = document.getElementById('list-members-container');
const membersList = document.getElementById('members-list');
const shareListBtn = document.getElementById('share-list-btn');
const leaveListBtn = document.getElementById('leave-list-btn');

let currentUser = null;
let currentListId = null;
let unsubscribeLists = null;

let currentFilter = 'all';
let unsubscribeItems = null;

// Armazena as listas e tarefas carregadas do Firestore.
let cachedLists = [];
let cachedItems = [];

// Identifica qual lista está sendo monitorada.
let listeningListId = null;

googleLoginBtn.addEventListener('click', async () => {
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (error) {
        console.error("Erro ao fazer login com o Google: ", error);
        alert("Não foi possível realizar o login. Tente novamente.");
    }
});

logoutBtn.addEventListener('click', async () => {
    try {
        await signOut(auth);
    } catch (error) {
        console.error("Erro ao fazer logout: ", error);
    }
});

onAuthStateChanged(auth, (user) => {
    if (user) {
        currentUser = user;

        userNameEl.textContent = user.displayName || "Usuário";
        userEmailEl.textContent = user.email || "";

        const fallbackAvatar = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.displayName || 'U')}&background=2563eb&color=fff`;
        userPhotoEl.src = user.photoURL || fallbackAvatar;
        userPhotoEl.onerror = () => { userPhotoEl.src = fallbackAvatar; };

        authContainer.classList.add('hidden');
        appContainer.classList.remove('hidden');

        listenToUserLists();
    } else {
        currentUser = null;
        currentListId = null;

        // Limpa os dados armazenados em memória.
        cachedLists = [];
        cachedItems = [];
        listeningListId = null;

        // Encerra a escuta das listas.
        if (unsubscribeLists) {
            unsubscribeLists();
            unsubscribeLists = null;
        }

        // Encerra a escuta das tarefas.
        if (unsubscribeItems) {
            unsubscribeItems();
            unsubscribeItems = null;
        }

        // Limpa os dados exibidos na interface.
        listSelect.innerHTML = "";
        itemsList.innerHTML = "";
        membersList.innerHTML = "";

        authContainer.classList.remove('hidden');
        appContainer.classList.add('hidden');

    }
});

function listenToUserLists() {
    if (!currentUser) return;

    // Encerra a escuta anterior.
    if (unsubscribeLists) {
        unsubscribeLists();
        unsubscribeLists = null;
    }

    const q = query(
        collection(db, "lists"),
        where("members", "array-contains", currentUser.email.toLowerCase())
    );

    unsubscribeLists = onSnapshot(q, (snapshot) => {

        // Atualiza as listas armazenadas em memória.
        cachedLists = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        }));

        listSelect.innerHTML = "";

        // Verifica se o usuário possui listas.
        if (cachedLists.length === 0) {
            currentListId = null;

            listenToCurrentListItems();

            membersList.innerHTML = "";
            listMembersContainer.classList.add('hidden');

            emptyState.classList.remove('hidden');
            listContent.classList.add('hidden');

            return;
        }

        emptyState.classList.add('hidden');
        listContent.classList.remove('hidden');

        // Preenche o seletor de listas.
        cachedLists.forEach(list => {
            const option = document.createElement('option');
            option.value = list.id;
            option.textContent = list.title;
            listSelect.appendChild(option);
        });

        // Mantém a lista selecionada, caso ainda exista.
        if (!cachedLists.some(list => list.id === currentListId)) {
            currentListId = cachedLists[0].id;
        }

        listSelect.value = currentListId;

        // Atualiza as tarefas e os membros.
        listenToCurrentListItems();

        const activeListData = cachedLists.find(
            list => list.id === currentListId
        );

        renderListMembers(activeListData);

    }, (error) => {
        console.error("Erro ao buscar listas: ", error);
    });
}

async function createNewList() {
    const listName = prompt("Digite o nome da nova lista (ex: Mercado, Casa, Trabalho):");
    
    if (!listName || listName.trim() === "") return;

    try {
        const newListRef = await addDoc(collection(db, "lists"), {
            title: listName.trim(),
            createdBy: currentUser.uid,
            members: [currentUser.email.toLowerCase()],
            createdAt: serverTimestamp()
        });

        currentListId = newListRef.id;
        console.log("Nova lista criada com ID:", currentListId);
    } catch (error) {
        console.error("Erro ao criar nova lista: ", error);
        alert("Erro ao criar a lista. Tente novamente.");
    }
}

async function editCurrentList() {
    if (!currentListId) return;

    const currentOption = listSelect.options[listSelect.selectedIndex];
    const newName = prompt("Digite o novo nome para esta lista:", currentOption.textContent);

    if (!newName || newName.trim() === "" || newName.trim() === currentOption.textContent) return;

    try {
        await updateDoc(doc(db, "lists", currentListId), {
            title: newName.trim()
        });
    } catch (error) {
        console.error("Erro ao renomear lista: ", error);
        alert("Não foi possível renomear a lista.");
    }
}

async function deleteCurrentList() {
    if (!currentListId) return;

    const confirmDelete = confirm("Tem certeza que deseja excluir esta lista? Esta ação não pode ser desfeita.");
    if (!confirmDelete) return;

    try {
        await deleteDoc(doc(db, "lists", currentListId));
        currentListId = null;
    } catch (error) {
        console.error("Erro ao excluir lista: ", error);
        alert("Erro ao excluir a lista.");
    }
}

createFirstListBtn.addEventListener('click', createNewList);
newListBtn.addEventListener('click', createNewList);
editListBtn.addEventListener('click', editCurrentList);
deleteListBtn.addEventListener('click', deleteCurrentList);

listSelect.addEventListener('change', (e) => {
    currentListId = e.target.value;

    // Atualiza a escuta das tarefas.
    listenToCurrentListItems();

    // Busca os membros nos dados já carregados.
    const activeListData = cachedLists.find(
        list => list.id === currentListId
    );

    renderListMembers(activeListData);
});

function listenToCurrentListItems() {

    // Evita reiniciar a escuta da mesma lista.
    if (
        currentListId &&
        listeningListId === currentListId &&
        unsubscribeItems
    ) {
        return;
    }

    // Encerra a escuta da lista anterior.
    if (unsubscribeItems) {
        unsubscribeItems();
        unsubscribeItems = null;
    }

    // Limpa os dados da lista anterior.
    cachedItems = [];
    listeningListId = null;
    itemsList.innerHTML = '';

    if (!currentListId) return;

    const listId = currentListId;

    const q = query(
        collection(db, "items"),
        where("listId", "==", listId)
    );

    listeningListId = listId;

    unsubscribeItems = onSnapshot(q, (snapshot) => {

        // Ignora resultados de uma lista anterior.
        if (currentListId !== listId) return;

        // Atualiza as tarefas armazenadas em memória.
        cachedItems = snapshot.docs.map(docSnap => ({
            id: docSnap.id,
            ...docSnap.data()
        }));

        // Ordena as tarefas por data de criação.
        cachedItems.sort((a, b) => {
            const timeA = a.createdAt
                ? a.createdAt.toMillis()
                : Date.now();

            const timeB = b.createdAt
                ? b.createdAt.toMillis()
                : Date.now();

            return timeB - timeA;
        });

        renderItems(cachedItems);

    }, (error) => {
        console.error("Erro ao buscar itens da lista: ", error);

        if (listeningListId === listId) {
            unsubscribeItems = null;
            listeningListId = null;
            cachedItems = [];
            itemsList.innerHTML = '';
        }
    });
}

function renderItems(items) {
    itemsList.innerHTML = '';

    const filteredItems = items.filter(item => {
        if (currentFilter === 'pending') return !item.completed;
        if (currentFilter === 'completed') return item.completed;
        return true;
    });

    if (filteredItems.length === 0) {
        itemsList.innerHTML = `<li style="text-align: center; color: var(--text-secondary); padding: 12px; font-size: 0.9rem;">Nenhum item encontrado nesta visualização.</li>`;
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
                    data-id="${item.id}"
                    class="toggle-checkbox"
                >
                <span class="item-text">${escapeHtml(item.text)}</span>
            </div>
            <button class="delete-btn" data-id="${item.id}" title="Excluir item">🗑️</button>
        `;

        itemsList.appendChild(li);
    });

    attachItemEventListeners();
}

itemForm.addEventListener('submit', async (e) => {
    e.preventDefault();

    const text = itemInput.value.trim();
    if (!text || !currentListId) return;

    try {
        await addDoc(collection(db, "items"), {
            text: text,
            completed: false,
            listId: currentListId,
            createdBy: currentUser.uid,
            authorName: currentUser.displayName || "Usuário",
            createdAt: serverTimestamp()
        });

        itemInput.value = '';
    } catch (error) {
        console.error("Erro ao adicionar item: ", error);
        alert("Erro ao salvar o item.");
    }
});

function attachItemEventListeners() {
    document.querySelectorAll('.toggle-checkbox').forEach(checkbox => {
        checkbox.addEventListener('change', async (e) => {
            const itemId = e.target.getAttribute('data-id');
            const isCompleted = e.target.checked;

            try {
                await updateDoc(doc(db, "items", itemId), {
                    completed: isCompleted
                });
            } catch (error) {
                console.error("Erro ao atualizar item: ", error);
            }
        });
    });

    document.querySelectorAll('.delete-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const itemId = e.target.getAttribute('data-id');

            try {
                await deleteDoc(doc(db, "items", itemId));
            } catch (error) {
                console.error("Erro ao excluir item: ", error);
            }
        });
    });
}

filterButtons.forEach(button => {
    button.addEventListener('click', () => {
        filterButtons.forEach(btn => btn.classList.remove('active'));
        button.classList.add('active');
        currentFilter = button.getAttribute('data-filter');

        // Aplica o filtro aos dados armazenados em memória.
        renderItems(cachedItems);
    });
});

function escapeHtml(text) {
    const div = document.createElement('div');
    div.innerText = text;
    return div.innerHTML;
}

function renderListMembers(listData) {
    if (!listData || !listData.members) {
        listMembersContainer.classList.add('hidden');
        return;
    }

    listMembersContainer.classList.remove('hidden');
    membersList.innerHTML = '';

    const isOwner = listData.createdBy === currentUser.uid;

    // Exibe os botões administrativos apenas para o proprietário.
    editListBtn.classList.toggle('hidden', !isOwner);
    deleteListBtn.classList.toggle('hidden', !isOwner);
    shareListBtn.classList.toggle('hidden', !isOwner);

    // Exibe a opção de sair apenas para membros convidados.
    leaveListBtn.classList.toggle('hidden', isOwner);

    listData.members.forEach(email => {
        const span = document.createElement('span');
        span.className = 'member-badge';
        
        const isSelf = email === currentUser.email.toLowerCase();
        const label = isSelf ? 'Você' : email;

        if (isOwner && !isSelf) {
            span.innerHTML = `${label} <button data-email="${email}" class="remove-member-btn" title="Remover membro">✕</button>`;
        } else {
            span.textContent = label;
        }

        membersList.appendChild(span);
    });

    attachMemberEventListeners();
}

function attachMemberEventListeners() {
    document.querySelectorAll('.remove-member-btn').forEach(btn => {
        btn.addEventListener('click', async (e) => {
            const emailToRemove = e.target.getAttribute('data-email');
            
            if (confirm(`Remover ${emailToRemove} desta lista?`)) {
                try {
                    await updateDoc(doc(db, "lists", currentListId), {
                        members: arrayRemove(emailToRemove)
                    });
                } catch (error) {
                    console.error("Erro ao remover membro: ", error);
                }
            }
        });
    });
}

shareListBtn.addEventListener('click', async () => {
    if (!currentListId) return;

    const emailInput = prompt("Digite o e-mail da pessoa que deseja convidar para esta lista:");
    if (!emailInput || emailInput.trim() === "") return;

    const targetEmail = emailInput.trim().toLowerCase();

    try {
        await updateDoc(doc(db, "lists", currentListId), {
            members: arrayUnion(targetEmail)
        });
        alert(`Lista compartilhada com ${targetEmail}!`);
    } catch (error) {
        console.error("Erro ao compartilhar lista: ", error);
        alert("Não foi possível compartilhar a lista.");
    }
});

leaveListBtn.addEventListener('click', async () => {
    if (!currentListId) return;

    if (confirm("Tem certeza que deseja sair desta lista compartilhada?")) {
        try {
            await updateDoc(doc(db, "lists", currentListId), {
                members: arrayRemove(currentUser.email.toLowerCase())
            });
            currentListId = null;
        } catch (error) {
            console.error("Erro ao sair da lista: ", error);
        }
    }
});

