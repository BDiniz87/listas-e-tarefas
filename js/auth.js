import { auth, googleProvider } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';

import {
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

// Elementos da interface de autenticação.
const authContainer = document.getElementById('auth-container');
const appContainer = document.getElementById('app-container');

const googleLoginBtn = document.getElementById('google-login-btn');
const logoutBtn = document.getElementById('logout-btn');

const userPhotoEl = document.getElementById('user-photo');
const userNameEl = document.getElementById('user-name');
const userEmailEl = document.getElementById('user-email');

// Inicializa o gerenciamento da autenticação.
export function initAuth(onLogin, onLogout) {

    googleLoginBtn.addEventListener('click', login);
    logoutBtn.addEventListener('click', logout);

    // Monitora as alterações na sessão do usuário.
    onAuthStateChanged(auth, (user) => {
        if (user) {
            state.currentUser = user;

            showUserProfile(user);

            authContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');

            onLogin();

        } else {
            clearSession();

            onLogout();

            authContainer.classList.remove('hidden');
            appContainer.classList.add('hidden');
        }
    });
}

// Realiza o login com Google.
async function login() {
    try {
        await signInWithPopup(auth, googleProvider);
    } catch (error) {
        handleError(
            error,
            "Não foi possível realizar o login. Tente novamente."
        );
    }
}

// Encerra a sessão do usuário.
async function logout() {
    try {
        await signOut(auth);
    } catch (error) {
        handleError(
            error,
            "Não foi possível sair da conta."
        );
    }
}

// Exibe os dados do usuário autenticado.
function showUserProfile(user) {
    userNameEl.textContent = user.displayName || "Usuário";
    userEmailEl.textContent = user.email || "";

    const name = encodeURIComponent(user.displayName || 'U');

    const fallbackAvatar =
        `https://ui-avatars.com/api/?name=${name}&background=2563eb&color=fff`;

    userPhotoEl.onerror = () => {
        userPhotoEl.onerror = null;
        userPhotoEl.src = fallbackAvatar;
    };

    userPhotoEl.src = user.photoURL || fallbackAvatar;
}

// Encerra os listeners e limpa o estado da sessão.
function clearSession() {

    if (state.unsubscribeLists) {
        state.unsubscribeLists();
        state.unsubscribeLists = null;
    }

    if (state.unsubscribeItems) {
        state.unsubscribeItems();
        state.unsubscribeItems = null;
    }

    state.currentUser = null;
    state.currentListId = null;
    state.cachedLists = [];
    state.cachedItems = [];
    state.listeningListId = null;
}