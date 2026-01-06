import { WebSocketServer } from 'ws'; // Використовуємо import замість require

const wss = new WebSocketServer({ port: 8080 }); // Запускаємо WebSocket сервер на порту 8080

// === КОНСТАНТИ АЛГОРИТМУ ДІФФІ-ХЕЛЛМАНА ===
// Сервер виступає як "довірена сторона", що задає параметри групи.
// Згідно з теорією[cite: 220, 221], ці числа є публічними:
const Q = 2426697107n; // Q - велике просте число (Prime Modulus)
const A = 17123207n;   // A - примітивний корінь (Generator)

let clients = [];

wss.on('connection', (ws) => {
  // Генеруємо унікальний ID для нового користувача (для ідентифікації в чаті)
  const id = Date.now();
  // Присвоюємо випадковий колір для візуалізації
  const color = '#' + Math.floor(Math.random()*16777215).toString(16);
  
  const clientData = {
    id,
    ws,
    color,
    publicKey: null // Сюди ми запишемо Y (відкритий ключ), який надішле клієнт
  };

  clients.push(clientData);

  console.log(`Новий клієнт: ${id}`);

  // === КРОК 1: ІНІЦІАЛІЗАЦІЯ ===
  // Як тільки клієнт підключився, ми відправляємо йому параметри Q та A.
  // Без них клієнт не зможе згенерувати свою пару ключів (X та Y).
  ws.send(JSON.stringify({
    type: 'INIT_PARAMS',
    payload: { 
        Q: Q.toString(), 
        A: A.toString(),
        myId: id
    }
  }));

  ws.on('message', (message) => {
    // У 'ws' повідомлення може приходити як Buffer, тому перетворюємо в рядок
    const messageString = message.toString();
    const data = JSON.parse(messageString);

    // === КРОК 2: ОТРИМАННЯ ВІДКРИТОГО КЛЮЧА ===
    // Клієнт обчислив Y = A^X mod Q і надсилає його нам.
    // Ми зберігаємо цей ключ, щоб потім передати іншим учасникам.
    if (data.type === 'PUBLIC_KEY') {
        clientData.publicKey = data.payload.publicKey;
        
        // Розсилаємо оновлений список всім, щоб вони побачили нового учасника та його ключ
        broadcastUserList();
    }

    // Звичайна пересилка повідомлень чату
    if (data.type === 'MESSAGE') {
        broadcastMessage(data.payload, id, color);
    }
  });

  // Обробка відключення клієнта
  ws.on('close', () => {
    clients = clients.filter(c => c.id !== id);
    broadcastUserList(); // Оновлюємо список, видаляючи того, хто вийшов
  });
});

// Функція розсилки списку користувачів
// Це критично для Діффі-Хеллмана: кожен клієнт отримує Public Key (Y) співрозмовника,
// щоб обчислити спільний секрет K = Y_c^X_b mod Q 
function broadcastUserList() {
    const users = clients.map(c => ({
        id: c.id,
        color: c.color,
        publicKey: c.publicKey // Відкритий ключ передається по мережі
    }));

    const message = JSON.stringify({
        type: 'USERS_UPDATE',
        payload: users
    });

    clients.forEach(c => c.ws.send(message));
}

// Функція розсилки повідомлень чату
function broadcastMessage(text, senderId, color) {
    const message = JSON.stringify({
        type: 'NEW_MESSAGE',
        payload: { text, senderId, color }
    });
    clients.forEach(c => c.ws.send(message));
}

console.log('Сервер запущено на порту 8080');