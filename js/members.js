import { requireOnline } from './services/connection.js';
import { db } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';

import {
    doc,
    updateDoc,
    arrayUnion,
    arrayRemove
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

import { showPrompt, showConfirm } from './components/modal.js';
import { showToast } from './components/toast.js';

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
    if (!requireOnline()) return;

    const emailInput = await showPrompt({
        title: 'Compartilhar lista',
        message: `Adicione uma pessoa à lista "${list.title}".`,
        label: 'E-mail',
        inputType: 'email',
        autocomplete: 'email',
        placeholder: 'nome@email.com',
        confirmText: 'Compartilhar',

        validate: value => {
            const email = value.trim().toLowerCase();

            if (!isValidEmail(email)) {
                return 'Digite um endereço de e-mail válido.';
            }

            const updatedList = state.cachedLists.find(
                item => item.id === list.id
            );

            if (updatedList?.members.includes(email)) {
                return 'Este usuário já faz parte da lista.';
            }

            return null;
        }
    });

    if (!emailInput || !isListOwner(list)) return;
    if (!requireOnline()) return;

    const targetEmail = emailInput.trim().toLowerCase();

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayUnion(targetEmail)
        });

        showToast(
            `Lista compartilhada com ${targetEmail}!`,
            'success'
        );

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
    if (!requireOnline()) return;

    const currentEmail = state.currentUser.email.toLowerCase();

    if (email === currentEmail) return;

    const confirmed = await showConfirm({
        title: 'Remover membro?',
        message: `${email} perderá o acesso à lista "${list.title}".`,
        confirmText: 'Remover membro',
        variant: 'danger'
    });

    if (!confirmed || !isListOwner(list)) return;
    if (!requireOnline()) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayRemove(email)
        });

        showToast('Membro removido com sucesso!', 'success');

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
    const user = state.currentUser;

    if (!list || !user || isListOwner(list)) return;
    if (!requireOnline()) return;

    const confirmed = await showConfirm({
        title: 'Sair da lista?',
        message: `Você perderá o acesso à lista "${list.title}".`,
        confirmText: 'Sair da lista',
        variant: 'danger'
    });

    if (
        !confirmed ||
        state.currentUser?.uid !== user.uid
    ) return;
    if (!requireOnline()) return;

    try {
        await updateDoc(doc(db, "lists", list.id), {
            members: arrayRemove(
                user.email.toLowerCase()
            )
        });

        showToast('Você saiu da lista.', 'info');

    } catch (error) {
        handleError(
            error,
            "Não foi possível sair da lista."
        );
    }
}