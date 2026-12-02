// Inicializa os recursos do PWA.
export function initPWA() {

    // Verifica se o navegador suporta Service Workers.
    if (!('serviceWorker' in navigator)) {
        console.warn('Service Worker não suportado.');
        return;
    }

    // Registra o Service Worker.
    navigator.serviceWorker
        .register(
            new URL('../sw.js', import.meta.url)
        )
        .then(registration => {

            console.info(
                'Service Worker registrado:',
                registration.scope
            );

        })
        .catch(error => {

            console.error(
                'Erro ao registrar o Service Worker:',
                error
            );

        });
}