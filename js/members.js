import { db } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';

import {
    doc,
    updateDoc,
    arrayUnion,
    arrayRemove
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

// Elementos da interface.
const listMembersContainer = document.getElementById('list-members-container');
const membersList = document.getElementById('members-list');

const shareListBtn = document.getElementById('share-list-btn');
const leaveListBtn = document.getElementById('leave-list-btn');
const editListBtn = document.getElementById('edit-list-btn');
const deleteListBtn = document.getElementById('delete-list-btn');

// Inicializa os eventos de gerenciamento de membros.
export function initMembers() {
    shareListBtn.addEventListener('click', shareList);
    leaveListBtn.addEventListener('click', leaveList);
}

// Retorna os dados da lista selecionada.
function getCurrentList() {
    return state.cachedLists.find(
        list => list.id === state.currentListId
    );
}

// Verifica se o usuário é proprietário da lista.
function isListOwner(listData) {
    return Boolean(
        listData &&
        state.currentUser &&
        listData.createdBy === state.currentUser.uid
    );
}

// Valida o formato básico de um endereço de e-mail.
function isValidEmail(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// Limpa a exibição dos membros.
export function clearMembers() {
    membersList.innerHTML = '';
    listMembersContainer.classList.add('hidden');
}

// Exibe os membros e controla os botões administrativos.
export function renderListMembers(listData) {

    if (!listData || !listData.members || !state.currentUser) {
        clearMembers();
        return;
    }

    listMembersContainer.classList.remove('hidden');
    membersList.innerHTML = '';

    const isOwner = isListOwner(listData);

    // Controla a visibilidade dos botões.
    editListBtn.classList.toggle('hidden', !isOwner);
    deleteListBtn.classList.toggle('hidden', !isOwner);
    shareListBtn.classList.toggle('hidden', !isOwner);
    leaveListBtn.classList.toggle('hidden', isOwner);

    const currentEmail = state.currentUser.email.toLowerCase();

    listData.members.forEach(email => {
        const span = document.createElement('span');

        span.className = 'member-badge';

        const isSelf = email === currentEmail;

        // Utiliza textContent para evitar injeção de HTML.
        span.textContent = isSelf ? 'Você' : email;

        if (isOwner && !isSelf) {
            const removeBtn = document.createElement('button');

            removeBtn.className = 'remove-member-btn';
            removeBtn.title = 'Remover membro';
            removeBtn.textContent = '✕';
            removeBtn.type = 'button';

            removeBtn.addEventListener('click', () => {
                removeMember(email);
            });

            span.appendChild(document.createTextNode(' '));
            span.appendChild(removeBtn);
        }

        membersList.appendChild(span);
    });
}

// Compartilha a lista com outro usuário.
async function shareList() {
    const list = getCurrentList();

    if (!isListOwner(list)) return;

    const emailInput = prompt(
        "Digite o e-mail da pessoa que deseja convidar para esta lista:"
    );

    if (!emailInput || !emailInput.trim()) return;

    const targetEmail = emailInput.trim().toLowerCase();

    // Verifica o formato do e-mail.
    if (!isValidEmail(targetEmail)) {
        alert("Digite um endereço de e-mail válido.");
        return;
    }

    // Evita compartilhar a lista com um membro existente.
    if (list.members.includes(targetEmail)) {
        alert("Este usuário já faz parte da lista.");
        return;
    }

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayUnion(targetEmail)
        });

        alert(`Lista compartilhada com ${targetEmail}!`);

    } catch (error) {
        handleError(
            error,
            "Não foi possível compartilhar a lista."
        );
    }
}

// Remove um membro da lista.
async function removeMember(email) {
    const list = getCurrentList();

    if (!isListOwner(list)) return;

    const currentEmail = state.currentUser.email.toLowerCase();

    // Impede que o proprietário remova a si mesmo.
    if (email === currentEmail) return;

    if (!confirm(`Remover ${email} desta lista?`)) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayRemove(email)
        });

    } catch (error) {
        handleError(
            error,
            "Não foi possível remover o membro."
        );
    }
}

// Permite que um membro saia de uma lista compartilhada.
async function leaveList() {
    const list = getCurrentList();

    if (!list || !state.currentUser || isListOwner(list)) return;

    if (!confirm(
        "Tem certeza que deseja sair desta lista compartilhada?"
    )) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayRemove(
                state.currentUser.email.toLowerCase()
            )
        });

        // O listener de listas atualizará a seleção automaticamente.

    } catch (error) {
        handleError(
            error,
            "Não foi possível sair da lista."
        );
    }
}