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

// Inicializa os módulos da aplicação.
initItems();
initMembers();
initLists();

// Inicializa o gerenciamento da sessão.
initAuth(
    listenToUserLists,
    () => {
        clearLists();
        clearMembers();

        document.getElementById('items-list').innerHTML = '';
    }
);