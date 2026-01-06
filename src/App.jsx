import { useState, useEffect, useRef } from 'react';
import './App.css'; 
// Імпорт функцій для алгоритму DH.
// modPow - модульне піднесення до степеня (A^X mod Q).
// generatePrivateKey - генерація випадкового числа X < Q.
import { modPow, generatePrivateKey } from './utils/diffieHellman';

function App() {
  // === СТАН ДОДАТКУ (State) ===
  const [messages, setMessages] = useState([]); // Історія чату
  const [users, setUsers] = useState([]);       // Список активних користувачів
  
  // Ключовий стан: параметри алгоритму Діффі-Хеллмана
   // Q - спільне просте число (модуль) [cite: 220]
   // A - спільний примітивний корінь (генератор) [cite: 221]
   // X - власний закритий ключ (секретне число) [cite: 224]
   // Y - власний відкритий ключ (обчислюється) [cite: 226]
  const [myParams, setMyParams] = useState({ Q: null, A: null, X: null, Y: null, myId: null });
  
  const [inputText, setInputText] = useState('');
  
  // WebSocket для реального часу (завдання: "реалізувати чат")
  const ws = useRef(null);
  const chatEndRef = useRef(null); 

  // === 1. ПІДКЛЮЧЕННЯ ДО СЕРВЕРА ===
  useEffect(() => {
    // Підключаємось до локального WS сервера
    ws.current = new WebSocket('ws://localhost:8080');

    ws.current.onmessage = (event) => {
      const data = JSON.parse(event.data);

      // ЕТАП 1: Отримання загальних параметрів (Q, A) від сервера
      // Сервер виступає як довірена сторона, що задає параметри групи.
      if (data.type === 'INIT_PARAMS') {
        const { Q, A, myId } = data.payload;
        
        // ЕТАП 2: Генерація власної пари ключів (клієнтська сторона)
         // 1. Генеруємо випадкове число X (Private Key), де X < Q [cite: 224]
        const X = generatePrivateKey(Q);
        
         // 2. Обчислюємо відкритий ключ Y = A^X mod Q [cite: 226]
        const Y = modPow(A, X, Q);

        // Зберігаємо параметри в стейт
        setMyParams({ Q, A, X: X.toString(), Y: Y.toString(), myId });

        // ЕТАП 3: Відправка відкритого ключа Y іншим учасникам
        // Ми публікуємо Y, щоб інші могли обчислити спільний секрет з нами.
        ws.current.send(JSON.stringify({
            type: 'PUBLIC_KEY',
            payload: { publicKey: Y.toString() }
        }));
      }

      // Оновлення списку користувачів (коли хтось новий підключився і надіслав свій Y)
      if (data.type === 'USERS_UPDATE') {
        setUsers(data.payload);
      }

      // Отримання нового повідомлення в чат
      if (data.type === 'NEW_MESSAGE') {
        setMessages(prev => [...prev, data.payload]);
      }
    };

    return () => ws.current.close();
  }, []);

  // Автоскрол до останнього повідомлення
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  // Функція відправки повідомлення
  const sendMessage = () => {
    if (!inputText.trim()) return;
    ws.current.send(JSON.stringify({
        type: 'MESSAGE',
        payload: inputText
    }));
    setInputText('');
  };

  const handleKeyPress = (e) => {
    if (e.key === 'Enter') sendMessage();
  };

  // === ІНТЕРФЕЙС ===
   // Реалізація вимоги "створити приємний та зрозумілий інтерфейс" [cite: 251]
  return (
    <div className="app-container">
      
      {/* ЛІВА ПАНЕЛЬ: Параметри безпеки та Користувачі */}
      <div className="sidebar">
        <div className="header">
          <h2>Secure Messenger</h2>
        </div>

        {/* Блок відображення параметрів DH */}
        <div className="security-panel">
          <div className="panel-title">Diffie-Hellman Parameters</div>
          <div className="param-row">
            <span className="param-label">Prime (Q)</span>
            {/* Відображаємо спільне просте число Q */}
            <span className="param-value">{myParams.Q || '...'}</span>
          </div>
          <div className="param-row">
            <span className="param-label">Generator (A)</span>
             {/* Відображаємо спільний примітивний корінь A */}
            <span className="param-value">{myParams.A || '...'}</span>
          </div>
          <div className="param-row">
            <span className="param-label">My Private Key (X)</span>
            {/* Секретний ключ X (тільки для мене) */}
            <span className="param-value secret-value">{myParams.X || '***'}</span>
          </div>
          <div className="param-row">
            <span className="param-label">My Public Key (Y)</span>
             {/* Відкритий ключ Y (видно всім) */}
            <span className="param-value">{myParams.Y || '***'}</span>
          </div>
        </div>

        <div className="users-title">ACTIVE USERS</div>
        <div className="users-list">
          {/* Список інших учасників чату */}
          {users.map(u => {
             if(u.id === myParams.myId) return null; // Не показуємо себе
             
             // ЕТАП 4: Обчислення спільного секретного ключа (K)
              // Формула: K = (Y_spivrozmovnyka)^X_miy mod Q [cite: 232, 237]
             let commonKey = '...';
             if (myParams.X && u.publicKey && myParams.Q) {
                 commonKey = modPow(u.publicKey, myParams.X, myParams.Q).toString();
             }

             return (
               <div key={u.id} className="user-card">
                 <div className="avatar" style={{backgroundColor: u.color}}>
                   {u.id.toString().slice(-1)}
                 </div>
                 <div className="user-info">
                   <div className="user-name">User {u.id}</div>
                   {/* Відображаємо спільний ключ, який ми обчислили з цим користувачем */}
                   <div className="key-badge">Key: {commonKey.slice(0, 15)}...</div>
                 </div>
               </div>
             )
          })}
        </div>
      </div>

      {/* ПРАВА ПАНЕЛЬ: ЧАТ */}
      <div className="chat-window">
        <div className="chat-messages">
          {messages.map((m, i) => {
            const isMe = m.senderId === myParams.myId;
            
            const nameStyle = { color: m.color };
            const bubbleStyle = !isMe ? { borderLeft: `4px solid ${m.color}` } : {};

            return (
              <div key={i} className={`message-wrapper ${isMe ? 'mine' : 'theirs'}`}>
                {!isMe && (
                    <span className="sender-name" style={nameStyle}>
                        User {m.senderId}
                    </span>
                )}
                
                <div className="message-bubble" style={bubbleStyle}>
                  {m.text}
                </div>
              </div>
            );
          })}
          <div ref={chatEndRef} />
        </div>

        <div className="chat-input-area">
          <input 
            className="chat-input"
            value={inputText} 
            onChange={e => setInputText(e.target.value)}
            onKeyPress={handleKeyPress}
            placeholder="Write a message..."
          />
          <button className="send-btn" onClick={sendMessage}>
            Send
          </button>
        </div>
      </div>

    </div>
  );
}

export default App;