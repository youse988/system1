import supabase from './supabase.js'

// --- Configuration & State ---
const ADMINS = [
    { username: 'admin1', password: '123', name: 'Admin One', avatar: 'A1' },
    { username: 'admin2', password: '456', name: 'Admin Two', avatar: 'A2' }
];

let currentAdmin = null;
let orders = [];
let messages = [];
let currentFilter = 'all';
let chatSubscription = null;
let unreadCount = 0;

// DOM Elements
const loginScreen = document.getElementById('login-screen');
const dashboard = document.getElementById('dashboard');
const loginForm = document.getElementById('login-form');
const loginError = document.getElementById('login-error');
const orderForm = document.getElementById('order-form');
const ordersList = document.getElementById('orders-list');
const emptyState = document.getElementById('empty-state');
const logoutBtn = document.getElementById('logout-btn');

// Chat Elements
const chatMessages = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const chatBadge = document.getElementById('chat-badge');

// --- Initialization ---
document.addEventListener('DOMContentLoaded', () => {
    checkAuth();
    setupEventListeners();
});

function setupEventListeners() {
    loginForm.addEventListener('submit', handleLogin);
    logoutBtn.addEventListener('click', handleLogout);

    document.querySelectorAll('.nav-item').forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            const tab = item.getAttribute('data-tab');
            showTab(tab);
        });
    });

    document.querySelectorAll('.filter-btn').forEach(btn => {
        btn.addEventListener('click', () => {
            document.querySelectorAll('.filter-btn').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            currentFilter = btn.getAttribute('data-filter');
            renderOrders();
        });
    });

    orderForm.addEventListener('submit', handleAddOrder);
    chatForm.addEventListener('submit', handleSendMessage);

    document.getElementById('order-search').addEventListener('input', (e) => {
        renderOrders(e.target.value.toLowerCase());
    });

    // Mobile Menu
    const menuToggle = document.getElementById('menu-toggle');
    const closeSidebar = document.getElementById('close-sidebar');
    const sidebar = document.getElementById('sidebar');

    if (menuToggle) menuToggle.addEventListener('click', () => sidebar.classList.add('open'));
    if (closeSidebar) closeSidebar.addEventListener('click', () => sidebar.classList.remove('open'));
}

// --- Auth Functions ---
function handleLogin(e) {
    e.preventDefault();
    const user = document.getElementById('username').value;
    const pass = document.getElementById('password').value;

    const admin = ADMINS.find(a => a.username === user && a.password === pass);

    if (admin) {
        currentAdmin = admin;
        localStorage.setItem('sys_logged_in', JSON.stringify(admin));
        loginError.style.display = 'none';
        updateAdminUI();
        switchToDashboard();
        fetchOrders();
        fetchMessages();
        setupChatRealtime();
    } else {
        loginError.style.display = 'block';
    }
}

function handleLogout() {
    if (chatSubscription) {
        supabase.removeChannel(chatSubscription);
        chatSubscription = null;
    }
    currentAdmin = null;
    localStorage.removeItem('sys_logged_in');
    loginScreen.classList.add('active');
    dashboard.classList.remove('active');
}

function checkAuth() {
    const savedAdmin = localStorage.getItem('sys_logged_in');
    if (savedAdmin) {
        currentAdmin = JSON.parse(savedAdmin);
        updateAdminUI();
        switchToDashboard();
        fetchOrders();
        fetchMessages();
        setupChatRealtime();
    }
}

function updateAdminUI() {
    if (currentAdmin) {
        document.getElementById('admin-name').textContent = currentAdmin.name;
        document.getElementById('admin-avatar').textContent = currentAdmin.avatar;
    }
}

function switchToDashboard() {
    loginScreen.classList.remove('active');
    dashboard.classList.add('active');
}

// --- Navigation ---
function showTab(tabId) {
    document.querySelectorAll('.nav-item').forEach(item => {
        item.classList.remove('active');
        if (item.getAttribute('data-tab') === tabId) item.classList.add('active');
    });

    document.querySelectorAll('.tab-content').forEach(tab => tab.classList.remove('active'));
    document.getElementById(`${tabId}-tab`).classList.add('active');

    if (window.innerWidth <= 1024) document.getElementById('sidebar').classList.remove('open');

    const titles = {
        'orders': 'Gestion des Commandes',
        'add-order': 'Ajouter une Commande',
        'stats': 'Tableau de Bord',
        'chat': 'Chat Inter-Admin'
    };
    document.getElementById('page-title').textContent = titles[tabId];

    if (tabId === 'chat') {
        unreadCount = 0;
        chatBadge.classList.add('hidden');
        chatBadge.textContent = '';
        setTimeout(() => {
            chatMessages.scrollTop = chatMessages.scrollHeight;
        }, 100);
    }
}

// --- Supabase Operations ---
async function fetchOrders() {
    const { data, error } = await supabase
        .from('orders')
        .select('*')
        .order('created_at', { ascending: false });

    if (error) {
        console.error('Error fetching orders:', error);
        showToast('Erreur lors du chargement des données');
        return;
    }

    orders = data;
    renderOrders();
    updateStats();
}

async function handleAddOrder(e) {
    e.preventDefault();

    const newOrder = {
        client_name: document.getElementById('client-name').value,
        phone: document.getElementById('client-phone').value,
        product: document.getElementById('product-name').value,
        price: parseFloat(document.getElementById('order-price').value),
        note: document.getElementById('order-note').value,
        status: 'pending',
        admin_user: currentAdmin.username
    };

    const { data, error } = await supabase
        .from('orders')
        .insert([newOrder])
        .select();

    if (error) {
        console.error('Error adding order:', error);
        showToast('Erreur lors de l\'enregistrement');
        return;
    }

    showToast('Commande enregistrée dans Supabase !');
    orderForm.reset();
    showTab('orders');
    fetchOrders(); // Recharger la liste
}

async function toggleOrderStatus(id) {
    const order = orders.find(o => o.id === id);
    if (!order) return;

    const newStatus = order.status === 'pending' ? 'confirmed' : 'pending';

    const { error } = await supabase
        .from('orders')
        .update({ status: newStatus })
        .eq('id', id);

    if (error) {
        showToast('Erreur de mise à jour');
        return;
    }

    showToast(`Statut : ${newStatus === 'confirmed' ? 'Confirmée' : 'En attente'}`);
    fetchOrders();
}

async function deleteOrder(id) {
    if (!confirm('Voulez-vous vraiment supprimer cette commande ?')) return;

    const { error } = await supabase
        .from('orders')
        .delete()
        .eq('id', id);

    if (error) {
        showToast('Erreur de suppression');
        return;
    }

    showToast('Commande supprimée');
    fetchOrders();
}

// --- UI Rendering ---
function renderOrders(searchQuery = '') {
    let filtered = orders;

    if (currentFilter !== 'all') {
        filtered = filtered.filter(o => o.status === currentFilter);
    }

    if (searchQuery) {
        filtered = filtered.filter(o => 
            o.client_name.toLowerCase().includes(searchQuery) || 
            o.product.toLowerCase().includes(searchQuery) ||
            o.phone.includes(searchQuery)
        );
    }

    ordersList.innerHTML = '';

    if (filtered.length === 0) {
        emptyState.classList.remove('hidden');
    } else {
        emptyState.classList.add('hidden');
        filtered.forEach(order => {
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td data-label="Client">
                    <div style="font-weight: 600;">${order.client_name}</div>
                    <div style="font-size: 0.8rem; color: var(--text-muted);">Par ${order.admin_user}</div>
                </td>
                <td data-label="Produit">
                    <div style="font-weight: 600;">${order.product}</div>
                    ${order.note ? `<div style="font-size: 0.8rem; color: var(--text-muted); font-style: italic;">Note: ${order.note}</div>` : ''}
                </td>
                <td data-label="Téléphone">${order.phone}</td>
                <td data-label="Prix" style="font-weight: 600;">${order.price.toLocaleString()} DA</td>
                <td data-label="Date">${new Date(order.created_at).toLocaleDateString('fr-FR')}</td>
                <td data-label="Statut">
                    <span class="badge ${order.status}">
                        ${order.status === 'pending' ? 'En attente' : 'Confirmée'}
                    </span>
                </td>
                <td data-label="Actions">
                    <div class="action-btns">
                        <button class="action-btn confirm" onclick="toggleOrderStatus(${order.id})" title="Changer Statut">
                            <i class="fas ${order.status === 'pending' ? 'fa-check' : 'fa-undo'}"></i>
                        </button>
                        <button class="action-btn delete" onclick="deleteOrder(${order.id})" title="Supprimer">
                            <i class="fas fa-trash"></i>
                        </button>
                    </div>
                </td>
            `;
            ordersList.appendChild(tr);
        });
    }
}

function updateStats() {
    const pending = orders.filter(o => o.status === 'pending').length;
    const confirmed = orders.filter(o => o.status === 'confirmed').length;
    const revenue = orders.filter(o => o.status === 'confirmed').reduce((sum, o) => sum + o.price, 0);

    document.getElementById('stat-pending').textContent = pending;
    document.getElementById('stat-confirmed').textContent = confirmed;
    document.getElementById('stat-revenue').textContent = `${revenue.toLocaleString()} DA`;
}

// --- Chat Operations ---
async function fetchMessages() {
    const { data, error } = await supabase
        .from('messages')
        .select('*')
        .order('created_at', { ascending: true });

    if (error) {
        console.error('Erreur de chargement des messages:', error.message, error.details);
        return;
    }

    messages = data;
    renderMessages();
}

function renderMessages() {
    if (messages.length === 0) return;

    chatMessages.innerHTML = '';
    let lastDate = null;

    messages.forEach(msg => {
        const msgDate = new Date(msg.created_at).toLocaleDateString('fr-FR');
        
        // Date separator
        if (msgDate !== lastDate) {
            const separator = document.createElement('div');
            separator.className = 'date-separator';
            separator.innerHTML = `<span>${msgDate === new Date().toLocaleDateString('fr-FR') ? "Aujourd'hui" : msgDate}</span>`;
            chatMessages.appendChild(separator);
            lastDate = msgDate;
        }

        const isSent = msg.sender === currentAdmin.username;
        const div = document.createElement('div');
        div.className = `message ${isSent ? 'sent' : 'received'}`;
        
        const time = new Date(msg.created_at).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
        
        div.innerHTML = `
            <div class="message-info">
                <span>${msg.sender === currentAdmin.username ? 'Moi' : msg.sender}</span>
            </div>
            <div class="message-bubble">
                ${msg.content}
            </div>
            <div class="message-info" style="margin-top: 2px;">
                <span>${time}</span>
                ${isSent ? '<i class="fas fa-check-double" style="color: #60a5fa; font-size: 0.6rem;"></i>' : ''}
            </div>
        `;
        chatMessages.appendChild(div);
    });
    
    chatMessages.scrollTop = chatMessages.scrollHeight;
}

async function handleSendMessage(e) {
    e.preventDefault();
    const content = chatInput.value.trim();
    if (!content) return;

    const newMessage = {
        sender: currentAdmin.username,
        content: content
    };

    chatInput.value = '';

    const { error } = await supabase
        .from('messages')
        .insert([newMessage]);

    if (error) {
        console.error('Erreur d\'envoi Supabase:', error.message, error.details);
        showToast('Erreur d\'envoi : ' + error.message);
    }
}

function setupChatRealtime() {
    if (chatSubscription) return;

    chatSubscription = supabase
        .channel('public:messages')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'messages' }, payload => {
            const newMessage = payload.new;
            messages.push(newMessage);
            renderMessages();

            // Notification si pas sur l'onglet chat
            const activeTab = document.querySelector('.nav-item.active').getAttribute('data-tab');
            if (activeTab !== 'chat' && newMessage.sender !== currentAdmin.username) {
                unreadCount++;
                chatBadge.textContent = unreadCount;
                chatBadge.classList.remove('hidden');
                
                // Petit effet sonore ou visuel optionnel
                const navItem = document.querySelector('.nav-item[data-tab="chat"]');
                navItem.style.animation = 'pulse 0.5s ease 2';
                setTimeout(() => navItem.style.animation = '', 1000);
            }
        })
        .subscribe();
}

// --- Utilities ---
function showToast(message) {
    const toast = document.createElement('div');
    toast.className = 'toast';
    toast.innerHTML = `<i class="fas fa-check-circle"></i> <span>${message}</span>`;
    document.body.appendChild(toast);
    toast.offsetHeight;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
        setTimeout(() => toast.remove(), 400);
    }, 3000);
}

function exportToCSV() {
    if (orders.length === 0) return alert('Aucune donnée.');
    const headers = ['Client', 'Produit', 'Telephone', 'Prix', 'Date', 'Statut', 'Admin'];
    const rows = orders.map(o => [o.client_name, o.product, o.phone, o.price, o.created_at, o.status, o.admin_user]);
    let csvContent = "data:text/csv;charset=utf-8," + headers.join(",") + "\n" + rows.map(e => e.join(",")).join("\n");
    const link = document.createElement("a");
    link.setAttribute("href", encodeURI(csvContent));
    link.setAttribute("download", `export_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
}

// Exposer les fonctions au window pour le HTML (Mode Module)
window.toggleOrderStatus = toggleOrderStatus;
window.deleteOrder = deleteOrder;
window.exportToCSV = exportToCSV;
window.showTab = showTab;
