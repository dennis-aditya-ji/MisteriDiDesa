// --- BAGIAN 1: KONFIGURASI DAN INISIALISASI ---

// GANTI BAGIAN DI BAWAH INI DENGAN KODE CONFIG DARI FIREBASE CONSOLE!
const firebaseConfig = {
	apiKey: "AIzaSyB4IeU_7ViQ2kU808nmvQT2fCl-hUhBYQw",
	authDomain: "misterididesa.firebaseapp.com",
	projectId: "misterididesa",
	storageBucket: "misterididesa.firebasestorage.app",
	messagingSenderId: "545743063394",
	appId: "1:545743063394:web:adc0c1888170772168043b"
};

const app = firebase.initializeApp(firebaseConfig);
const db = app.firestore();
const auth = app.auth();

let currentUserId = null; 
let isHost = false;       
let currentLobbyId = null;
let gameDataCache = null; 

// LOGIKA AUTENTIKASI DAN LOGIN
function loginAnonimOtomatis() {
    auth.signInAnonymously().catch(error => {
        document.getElementById('status').textContent = "Gagal terhubung.";
    });
}

auth.onAuthStateChanged(user => {
    if (user) {
        currentUserId = user.uid;
        document.getElementById('status').textContent = `Status: Terhubung sebagai User ID: ${currentUserId.substring(0, 8)}...`;
        mulaiMendengarkanChat();
        
        document.getElementById('lobby-menu').innerHTML = `
            <button onclick="buatLobi()">+ Buat Lobi Baru</button>
            <h3>Atau Gabung Lobi:</h3>
            <input type="text" id="input-lobby-id" placeholder="Kode Lobi" style="padding: 12px; margin-right: 5px;">
            <button onclick="gabungLobi(document.getElementById('input-lobby-id').value)">Gabung</button>`;
        
    } else {
        loginAnonimOtomatis();
    }
});

// --- BAGIAN 2: LOGIKA CHAT REAL-TIME ---
function kirimPesan() {
    const inputElement = document.getElementById('chat-input');
    const text = inputElement.value.trim();
    if (text === '' || !currentUserId) return;

    db.collection('messages').add({
        userId: currentUserId,
        senderName: 'Anonim-' + currentUserId.substring(0, 4),
        text: text,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => { inputElement.value = ''; });
}

function mulaiMendengarkanChat() {
    db.collection('messages')
        .orderBy('timestamp', 'asc')
        .limit(50)
        .onSnapshot(snapshot => {
            const chatContainer = document.getElementById('chat-container');
            chatContainer.innerHTML = ''; 
            snapshot.forEach(doc => {
                const data = doc.data();
                const p = document.createElement('p');
                p.textContent = `[${data.senderName}]: ${data.text}`;
                chatContainer.appendChild(p);
            });
            chatContainer.scrollTop = chatContainer.scrollHeight;
        });
}

// --- BAGIAN 3: LOGIKA LOBI DAN ROOMS ---
function buatLobi() {
    if (!currentUserId) return;

    const lobbyId = 'LOBY_' + Math.random().toString(36).substring(2, 7).toUpperCase();

    db.collection('games').doc(lobbyId).set({
        hostId: currentUserId,
        status: 'waiting_for_players',
        players: [
            { userId: currentUserId, isAlive: true, role: null, name: 'Anonim Host', votes: 0 }
        ],
        minPlayers: 4,
        maxPlayers: 7,
        createdAt: firebase.firestore.FieldValue.serverTimestamp()
    }).then(() => {
        isHost = true;
        gabungLobi(lobbyId);
    });
}

function gabungLobi(lobbyId) {
    currentLobbyId = lobbyId.toUpperCase();
    
    db.collection('games').doc(currentLobbyId).onSnapshot(doc => {
        const gameData = doc.data();
        if (!gameData) { 
            document.getElementById('status').textContent = "Lobi tidak ditemukan!";
            currentLobbyId = null;
            return;
        }
        
        gameDataCache = gameData;
        
        // Logika Bergabung
        const isPlayerInLobby = gameData.players.some(p => p.userId === currentUserId);
        if (!isPlayerInLobby && gameData.status === 'waiting_for_players') {
            const newPlayer = { userId: currentUserId, isAlive: true, role: null, name: 'Pemain Desa', votes: 0 };
            db.collection('games').doc(currentLobbyId).update({
                players: [...gameData.players, newPlayer]
            });
        }
        
        updateLobbyUI(gameData, currentLobbyId);
        
        // Pemicu Logika Bot Otomatis
        if (isHost && gameData.status !== 'waiting_for_players' && gameData.status !== 'game_over') {
            handleBotLogic(gameData);
        }
    });
}

function updateLobbyUI(gameData, lobbyId) {
    const lobbyMenu = document.getElementById('lobby-menu');
    const lobbyInfo = document.getElementById('current-lobby-info');
    lobbyMenu.style.display = 'none';
    
    // Tampilkan tombol Host dan status
    const isReadyToStart = gameData.players.length >= gameData.minPlayers;
    
    const startButton = (gameData.hostId === currentUserId && gameData.status === 'waiting_for_players') ?
        `<button onclick="mulaiGame()" ${isReadyToStart ? '' : 'disabled'}>Mulai Game (${gameData.players.length}/${gameData.maxPlayers})</button>` : '';

    lobbyInfo.innerHTML = `
        <h2>Lobi Aktif: ${lobbyId}</h2>
        <p>Status: **${gameData.status.toUpperCase()}**</p>
        <p>Pemain (${gameData.players.length}/${gameData.maxPlayers}):</p>
        <ul>${gameData.players.map(p => `<li>${p.name} (${p.isAlive ? 'Hidup' : 'Mati'})</li>`).join('')}</ul>
        ${startButton}
    `;
}

// --- BAGIAN 4: KERANGKA LOGIKA BOT OTOMATIS (SISTEM DESA) ---

// DATA PERAN KUSTOM ANDA
const daftarPeran = ["Penghasut Desa", "Dokter Polindes", "Pak RT", "Hansip Desa", "Pensiunan Tentara", "Warga Desa", "Warga Desa"];

function acakArray(array) {
    for (let i = array.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [array[i], array[j]] = [array[j], array[i]];
    }
    return array;
}

function kirimPesanBot(teksPesan) {
    db.collection('messages').add({
        userId: 'BOT_DESA',
        senderName: 'Sistem Bot Desa',
        text: teksPesan,
        timestamp: firebase.firestore.FieldValue.serverTimestamp()
    });
}

// FUNGSI UTAMA BOT: Memulai Game & Alokasi Peran
function mulaiGame() {
    if (!isHost || !currentLobbyId || gameDataCache.players.length < gameDataCache.minPlayers) return;

    const rolesToAssign = acakArray(daftarPeran.slice(0, gameDataCache.players.length));
    const updatedPlayers = gameDataCache.players.map((p, index) => ({
        ...p,
        role: rolesToAssign[index]
    }));
    
    // Mulai Malam 1
    db.collection('games').doc(currentLobbyId).update({
        players: updatedPlayers,
        status: 'night_action', 
        currentDay: 1,
        nightTargets: { kill: null, protect: null, seer: null, vigilante: null }, 
        naratorMessage: 'Game dimulai! Malam tiba...'
    });
}

// FUNGSI KRITIS: Mengatur Siklus Otomatis (Timer)
function handleBotLogic(gameData) {
    if (!isHost) return;
    const nightDuration = 60000; // 60 detik
    
    if (gameData.status === 'night_action') {
        setTimeout(() => {
            if (gameDataCache.status === 'night_action') {
                resolveNightActions(gameDataCache);
            }
        }, nightDuration);
    } 
    // Logika Timer Hari akan ditambahkan di sini
}

// FUNGSI KRITIS: Resolusi Malam (Akan diisi detailnya nanti)
function resolveNightActions(gameData) {
    // Logika perhitungan siapa yang mati/selamat ada di sini
    
    kirimPesanBot(`Pagi telah tiba. Diskusi dimulai!`);
    db.collection('games').doc(currentLobbyId).update({
        status: 'day_voting',
        currentDay: gameData.currentDay + 1,
    });
    
    checkKondisiMenang(gameData);
}

function checkKondisiMenang(gameData) {
    // Logika menghitung Penghasut vs. Warga
    // Jika menang, game over
}