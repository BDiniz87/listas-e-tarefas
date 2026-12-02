import { initAuth } from './auth.js';

import {
    initItems
} from './items.js';

import {
    initMembers,
    clearMembers
} from './members.js';

import {
    initLists,
    listenToUserLists,
    clearLists
} from './lists.js';

import { initPWA } from './pwa.js';

import {
    initConnection,
    resetConnection
} from './services/connection.js';

// Inicializa os módulos da aplicação.
initItems();
initMembers();
initLists();
initConnection();

// Inicializa o gerenciamento da sessão.
initAuth(
    () => {
        resetConnection();
        listenToUserLists();
    },
    () => {
        resetConnection();

        clearLists();
        clearMembers();

        document.getElementById('items-list').innerHTML = '';
    }
);

initPWA();