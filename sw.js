// Identificação e versão do cache.
const CACHE_PREFIX = 'listas-tarefas-';
const CACHE_NAME = `${CACHE_PREFIX}v4`;

// Arquivos essenciais do aplicativo.
const APP_FILES = [
    './',
    './index.html',
    './style.css',
    './manifest.json',

    // Módulos JavaScript.
    './js/main.js',
    './js/pwa.js',
    './js/auth.js',
    './js/items.js',
    './js/lists.js',
    './js/members.js',
    './js/sorting.js',
    './js/state.js',
    './js/utils.js',

    // Componentes reutilizáveis.
    './js/components/modal.js',
    './js/components/toast.js',
    './css/components/modal.css',
    './css/components/toast.css',
    './css/components/connection.css',

    // Serviços.
    './js/services/firebase.js',
    './js/services/offline.js',
    './js/services/connection.js',

    // SDK do Firebase.
    'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js',
    'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js',
    'https://www.gstatic.com/firebasejs/10.8.0/firebase-firestore.js',

    // Ícones.
    './icons/apple-touch-icon.png',
    './icons/icon-192.png',
    './icons/icon-512.png',
    './icons/icon-maskable-512.png'
];

// Converte os caminhos relativos em URLs absolutas.
const APP_URLS = new Set(
    APP_FILES.map(file =>
        new URL(file, self.registration.scope).href
    )
);

// Instalação: armazena os arquivos essenciais.
self.addEventListener('install', event => {

    event.waitUntil(
        caches.open(CACHE_NAME)
            .then(cache => cache.addAll(APP_FILES))
    );

});

// Ativação: remove caches antigos deste aplicativo.
self.addEventListener('activate', event => {

    event.waitUntil(
        caches.keys()
            .then(cacheNames => Promise.all(
                cacheNames
                    .filter(name =>
                        name.startsWith(CACHE_PREFIX) &&
                        name !== CACHE_NAME
                    )
                    .map(name => caches.delete(name))
            ))
            .then(() => self.clients.claim())
    );

});

// Intercepta as requisições do aplicativo.
self.addEventListener('fetch', event => {

    const request = event.request;
    const url = new URL(request.url);

    // Ignora operações que não sejam de leitura.
    if (request.method !== 'GET') return;

    // Armazena os módulos JavaScript do SDK do Firebase.
    if (
        url.origin === 'https://www.gstatic.com' &&
        url.pathname.startsWith('/firebasejs/10.8.0/') &&
        url.pathname.endsWith('.js')
    ) {
        event.respondWith(cacheFirst(request));
        return;
    }

    // Ignora os demais serviços externos.
    if (url.origin !== self.location.origin) return;

    // Intercepta somente arquivos conhecidos.
    if (!APP_URLS.has(url.href)) return;

    // Ícones: prioriza o cache.
    if (url.pathname.includes('/icons/')) {
        event.respondWith(cacheFirst(request));
        return;
    }

    // HTML, CSS e JavaScript: prioriza a rede.
    event.respondWith(networkFirst(request));

});

// Estratégia Cache First.
async function cacheFirst(request) {

    const cache = await caches.open(CACHE_NAME);
    const cachedResponse = await cache.match(request);

    if (cachedResponse) {
        return cachedResponse;
    }

    const response = await fetch(request);

    if (response.ok) {
        await cache.put(request, response.clone());
    }

    return response;
}

// Estratégia Network First.
async function networkFirst(request) {

    const cache = await caches.open(CACHE_NAME);

    try {

        const response = await fetch(request);

        if (response.ok) {
            await cache.put(request, response.clone());
        }

        return response;

    } catch (error) {

        const cachedResponse = await cache.match(request);

        if (cachedResponse) {
            return cachedResponse;
        }

        return Response.error();
    }
}