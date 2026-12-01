
const toastTypes = {
    success: { title: 'Sucesso', icon: '✓' },
    error: { title: 'Erro', icon: '!' },
    warning: { title: 'Atenção', icon: '!' },
    info: { title: 'Informação', icon: 'i' }
};

// Cria o container de notificações quando necessário.
function getToastContainer() {
    let container = document.getElementById('toast-container');

    if (!container) {
        container = document.createElement('div');
        container.id = 'toast-container';
        container.className = 'toast-container';

        document.body.appendChild(container);
    }

    return container;
}

// Exibe uma notificação personalizada.
export function showToast(message, type = 'info', duration = 4000) {

    const config = toastTypes[type] || toastTypes.info;
    const container = getToastContainer();

    const toast = document.createElement('div');

    toast.className = `toast toast-${type}`;

    // Permite que leitores de tela anunciem a mensagem.
    toast.setAttribute(
        'role',
        type === 'error' ? 'alert' : 'status'
    );

    // Estrutura da notificação.
    const icon = document.createElement('span');
    icon.className = 'toast-icon';
    icon.textContent = config.icon;
    icon.setAttribute('aria-hidden', 'true');

    const content = document.createElement('div');
    content.className = 'toast-content';

    const title = document.createElement('strong');
    title.className = 'toast-title';
    title.textContent = config.title;

    const description = document.createElement('p');
    description.className = 'toast-message';
    description.textContent = message;

    const closeBtn = document.createElement('button');
    closeBtn.className = 'toast-close';
    closeBtn.type = 'button';
    closeBtn.textContent = '×';
    closeBtn.setAttribute('aria-label', 'Fechar notificação');

    content.append(title, description);
    toast.append(icon, content, closeBtn);

    container.appendChild(toast);

    let timeout;
    let closing = false;

    // Remove a notificação com uma transição suave.
    function closeToast() {
        if (closing) return;

        closing = true;

        clearTimeout(timeout);

        toast.classList.add('toast-exit');

        setTimeout(() => {
            toast.remove();
        }, 200);
    }

    function startTimer() {
        clearTimeout(timeout);

        if (duration > 0 && !closing) {
            timeout = setTimeout(closeToast, duration);
        }
    }

    closeBtn.addEventListener('click', closeToast);

    // Pausa o fechamento durante a interação.
    toast.addEventListener('mouseenter', () => {
        clearTimeout(timeout);
    });

    toast.addEventListener('mouseleave', () => {
        if (!toast.contains(document.activeElement)) {
            startTimer();
        }
    });

    toast.addEventListener('focusin', () => {
        clearTimeout(timeout);
    });

    toast.addEventListener('focusout', event => {
        if (!toast.contains(event.relatedTarget)) {
            startTimer();
        }
    });

    startTimer();
}
