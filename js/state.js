// Estado compartilhado da aplicação.
export const state = {

    // Usuário autenticado e lista selecionada.
    currentUser: null,
    currentListId: null,

    // Preferências de visualização.
    currentFilter: 'all',
    currentSort: 'pending',

    // Funções de encerramento dos listeners.
    unsubscribeLists: null,
    unsubscribeItems: null,

    // Dados carregados do Firestore.
    cachedLists: [],
    cachedItems: [],

    // Identifica a lista monitorada atualmente.
    listeningListId: null
};