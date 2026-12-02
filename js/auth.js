import { auth, googleProvider, db } from './services/firebase.js';
import { state } from './state.js';
import { handleError } from './utils.js';
import { requireOnline } from './services/connection.js';
import { showToast } from './components/toast.js';

import {
    signInWithPopup,
    signOut,
    onAuthStateChanged
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js";

import {
    waitForPendingWrites
} from "https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js";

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

        clearSession();

        if (user) {

            state.currentUser = user;

            showUserProfile(user);

            authContainer.classList.add('hidden');
            appContainer.classList.remove('hidden');

            onLogin();

        } else {

            onLogout();

            authContainer.classList.remove('hidden');
            appContainer.classList.add('hidden');
        }
    });
}

// Realiza o login com Google.
async function login() {

    if (!requireOnline()) return;
    if (googleLoginBtn.disabled) return;

    googleLoginBtn.disabled = true;

    try {

        await signInWithPopup(auth, googleProvider);

    } catch (error) {

        handleError(
            error,
            "Não foi possível realizar o login. Tente novamente."
        );

    } finally {

        googleLoginBtn.disabled = false;
    }
}

// Aguarda as gravações pendentes com limite de tempo.
async function waitForSync(timeout = 10000) {

    let timer;

    try {

        await Promise.race([

            waitForPendingWrites(db),

            new Promise((_, reject) => {
                timer = setTimeout(() => {
                    reject(new Error('sync-timeout'));
                }, timeout);
            })
        ]);

    } finally {

        clearTimeout(timer);
    }
}

// Encerra a sessão do usuário.
async function logout() {

    if (!requireOnline()) return;
    if (logoutBtn.disabled) return;

    const userId = state.currentUser?.uid;

    if (!userId) return;

    logoutBtn.disabled = true;

    // Impede novas interações durante o encerramento.
    appContainer.inert = true;

    try {

        // Aguarda as gravações já pendentes no Firestore.
        await waitForSync();

        if (state.currentUser?.uid !== userId) return;
        if (!requireOnline()) return;

        await signOut(auth);

    } catch (error) {

        if (error.message === 'sync-timeout') {

            showToast(
                'Não foi possível concluir a sincronização. Tente sair novamente quando a conexão estiver estável.',
                'warning',
                6000
            );

        } else {

            handleError(
                error,
                "Não foi possível sair da conta."
            );
        }

    } finally {

        logoutBtn.disabled = false;
        appContainer.inert = false;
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

    // Limpa os dados do perfil anterior.
    userNameEl.textContent = '';
    userEmailEl.textContent = '';

    userPhotoEl.onerror = null;
    userPhotoEl.removeAttribute('src');

    // Limpa o campo de cadastro de tarefas.
    document.getElementById('item-input').value = '';
}