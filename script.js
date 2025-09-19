// Firebase 설정
import { initializeApp } from "https://www.gstatic.com/firebasejs/12.3.0/firebase-app.js";
import {
  getDatabase,
  ref,
  push,
  set,
  remove,
  onValue,
  update,
} from "https://www.gstatic.com/firebasejs/12.3.0/firebase-database.js";

// Firebase 구성
const firebaseConfig = {
  apiKey: "AIzaSyA5N5fqY_9w283AA2RXa2z_ybrrPP5goOA",
  authDomain: "vc-todolist.firebaseapp.com",
  databaseURL: "https://vc-todolist-default-rtdb.firebaseio.com",
  projectId: "vc-todolist",
  storageBucket: "vc-todolist.firebasestorage.app",
  messagingSenderId: "150284771392",
  appId: "1:150284771392:web:a50edad6b8b329e6c6ffa5",
  databaseURL: "https://vc-todolist-default-rtdb.firebaseio.com/",
};

// Firebase 초기화
const firebaseApp = initializeApp(firebaseConfig);
const database = getDatabase(firebaseApp);

// 할일 관리 앱
class TodoApp {
  constructor() {
    this.todos = [];
    this.currentFilter = "all";
    this.editingId = null;
    this.todosRef = ref(database, "todos");

    this.initializeElements();
    this.bindEvents();
    this.loadTodosFromFirebase();
  }

  initializeElements() {
    this.todoInput = document.getElementById("todoInput");
    this.addBtn = document.getElementById("addBtn");
    this.todoList = document.getElementById("todoList");
    this.emptyState = document.getElementById("emptyState");
    this.filterBtns = document.querySelectorAll(".filter-btn");
    this.totalCount = document.getElementById("totalCount");
    this.activeCount = document.getElementById("activeCount");
    this.completedCount = document.getElementById("completedCount");
  }

  bindEvents() {
    // 할일 추가
    this.addBtn.addEventListener("click", () => this.addTodo());
    this.todoInput.addEventListener("keypress", (e) => {
      if (e.key === "Enter") {
        this.addTodo();
      }
    });

    // 필터 버튼
    this.filterBtns.forEach((btn) => {
      btn.addEventListener("click", (e) => {
        this.setFilter(e.target.dataset.filter);
      });
    });

    // 모바일 터치 이벤트 개선
    this.addBtn.addEventListener("touchend", (e) => {
      e.preventDefault();
      this.addTodo();
    });

    // 입력 필드 포커스 시 모바일 키보드 대응
    this.todoInput.addEventListener("focus", () => {
      // iOS Safari에서 줌 방지
      if (window.innerWidth < 768) {
        document
          .querySelector('meta[name="viewport"]')
          .setAttribute("content", "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no");
      }
    });

    this.todoInput.addEventListener("blur", () => {
      // 포커스 해제 시 원래 뷰포트로 복원
      if (window.innerWidth < 768) {
        document
          .querySelector('meta[name="viewport"]')
          .setAttribute("content", "width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no");
      }
    });
  }

  // Firebase에서 할일 목록 로드
  loadTodosFromFirebase() {
    onValue(
      this.todosRef,
      (snapshot) => {
        const data = snapshot.val();
        if (data) {
          this.todos = Object.keys(data).map((key) => ({
            id: key,
            ...data[key],
          }));
        } else {
          this.todos = [];
        }
        // 편집 모드 초기화
        this.editingId = null;
        this.render();
        this.updateStats();
      },
      (error) => {
        console.error("Firebase 데이터 로드 실패:", error);
        this.showNotification("데이터를 불러오는데 실패했습니다.", "error");
      }
    );
  }

  addTodo() {
    const text = this.todoInput.value.trim();
    if (!text) {
      this.showNotification("할일을 입력해주세요!", "warning");
      return;
    }

    const todo = {
      text: text,
      completed: false,
      createdAt: new Date().toISOString(),
    };

    // Firebase에 할일 추가
    push(this.todosRef, todo)
      .then(() => {
        this.todoInput.value = "";
        this.showNotification("할일이 추가되었습니다!", "success");
        this.scrollToTop();
      })
      .catch((error) => {
        console.error("할일 추가 실패:", error);
        this.showNotification("할일 추가에 실패했습니다.", "error");
      });
  }

  toggleTodo(id) {
    const todo = this.todos.find((t) => t.id === id);
    if (todo) {
      const todoRef = ref(database, `todos/${id}`);
      const updates = {
        completed: !todo.completed,
      };

      update(todoRef, updates)
        .then(() => {
          const message = !todo.completed ? "할일을 완료했습니다! 🎉" : "할일을 다시 진행중으로 변경했습니다.";
          this.showNotification(message, "info");
        })
        .catch((error) => {
          console.error("할일 상태 변경 실패:", error);
          this.showNotification("할일 상태 변경에 실패했습니다.", "error");
        });
    }
  }

  deleteTodo(id) {
    if (confirm("정말로 이 할일을 삭제하시겠습니까?")) {
      const todoRef = ref(database, `todos/${id}`);

      remove(todoRef)
        .then(() => {
          this.showNotification("할일이 삭제되었습니다.", "info");
        })
        .catch((error) => {
          console.error("할일 삭제 실패:", error);
          this.showNotification("할일 삭제에 실패했습니다.", "error");
        });
    }
  }

  startEdit(id) {
    // 기존 편집 모드가 있다면 종료
    if (this.editingId && this.editingId !== id) {
      this.cancelEdit();
    }

    this.editingId = id;
    this.render();

    // 편집 모드로 전환 후 입력 필드에 포커스
    setTimeout(() => {
      const editInput = document.querySelector(`.todo-item[data-id="${id}"] input`);
      if (editInput) {
        editInput.focus();
        editInput.select();
      }
    }, 100);
  }

  saveEdit(id, newText) {
    const todo = this.todos.find((t) => t.id === id);
    if (todo && newText && newText.trim()) {
      // 수정된 텍스트가 기존 텍스트와 같은지 확인
      if (newText.trim() === todo.text) {
        this.editingId = null;
        this.render();
        return;
      }

      const todoRef = ref(database, `todos/${id}`);
      const updates = {
        text: newText.trim(),
      };

      update(todoRef, updates)
        .then(() => {
          this.editingId = null;
          this.showNotification("할일이 수정되었습니다!", "success");
        })
        .catch((error) => {
          console.error("할일 수정 실패:", error);
          this.showNotification("할일 수정에 실패했습니다.", "error");
        });
    } else if (!newText || !newText.trim()) {
      this.showNotification("할일 내용을 입력해주세요!", "warning");
    }
  }

  cancelEdit() {
    this.editingId = null;
    this.render();
  }

  setFilter(filter) {
    this.currentFilter = filter;

    // 필터 버튼 활성화 상태 업데이트
    this.filterBtns.forEach((btn) => {
      btn.classList.remove("active");
      if (btn.dataset.filter === filter) {
        btn.classList.add("active");
      }
    });

    this.render();
  }

  getFilteredTodos() {
    switch (this.currentFilter) {
      case "active":
        return this.todos.filter((todo) => !todo.completed);
      case "completed":
        return this.todos.filter((todo) => todo.completed);
      default:
        return this.todos;
    }
  }

  render() {
    const filteredTodos = this.getFilteredTodos();

    if (filteredTodos.length === 0) {
      this.todoList.style.display = "none";
      this.emptyState.classList.add("show");
      this.updateEmptyStateMessage();
    } else {
      this.todoList.style.display = "block";
      this.emptyState.classList.remove("show");
    }

    this.todoList.innerHTML = filteredTodos.map((todo) => this.createTodoHTML(todo)).join("");

    // 이벤트 리스너 재바인딩
    this.bindTodoEvents();
  }

  createTodoHTML(todo) {
    const isEditing = this.editingId === todo.id;

    return `
            <div class="todo-item ${todo.completed ? "completed" : ""}" data-id="${todo.id}">
                <div class="todo-checkbox ${todo.completed ? "checked" : ""}" data-action="toggle" data-id="${todo.id}">
                </div>
                <div class="todo-text ${isEditing ? "editing" : ""}">
                    ${
                      isEditing
                        ? `<input type="text" value="${this.escapeHtml(todo.text)}" maxlength="100" 
                                data-action="edit-input" data-id="${todo.id}">`
                        : this.escapeHtml(todo.text)
                    }
                </div>
                <div class="todo-actions">
                    ${
                      isEditing
                        ? `<button class="action-btn save-btn" data-action="save" data-id="${todo.id}">
                            <i class="fas fa-check"></i>
                        </button>
                        <button class="action-btn cancel-btn" data-action="cancel">
                            <i class="fas fa-times"></i>
                        </button>`
                        : `<button class="action-btn edit-btn" data-action="edit" data-id="${todo.id}">
                            <i class="fas fa-edit"></i>
                        </button>
                        <button class="action-btn delete-btn" data-action="delete" data-id="${todo.id}">
                            <i class="fas fa-trash"></i>
                        </button>`
                    }
                </div>
            </div>
        `;
  }

  bindTodoEvents() {
    // 이벤트 위임을 사용하여 모든 할일 이벤트 처리
    this.todoList.addEventListener("click", (e) => {
      const action = e.target.closest("[data-action]")?.dataset.action;
      const id = e.target.closest("[data-id]")?.dataset.id;

      if (!action) return;

      switch (action) {
        case "toggle":
          this.toggleTodo(id);
          break;
        case "edit":
          this.startEdit(id);
          break;
        case "delete":
          this.deleteTodo(id);
          break;
        case "save":
          const input = document.querySelector(`[data-id="${id}"] input`);
          this.saveEdit(id, input ? input.value : "");
          break;
        case "cancel":
          this.cancelEdit();
          break;
      }
    });

    // 모바일 터치 이벤트 처리
    this.todoList.addEventListener("touchend", (e) => {
      e.preventDefault();
      const action = e.target.closest("[data-action]")?.dataset.action;
      const id = e.target.closest("[data-id]")?.dataset.id;

      if (!action) return;

      switch (action) {
        case "toggle":
          this.toggleTodo(id);
          break;
        case "edit":
          this.startEdit(id);
          break;
        case "delete":
          this.deleteTodo(id);
          break;
        case "save":
          const input = document.querySelector(`[data-id="${id}"] input`);
          this.saveEdit(id, input ? input.value : "");
          break;
        case "cancel":
          this.cancelEdit();
          break;
      }
    });

    // 편집 입력 필드 이벤트 처리
    this.todoList.addEventListener("keydown", (e) => {
      if (e.target.dataset.action === "edit-input") {
        if (e.key === "Enter") {
          const id = e.target.dataset.id;
          this.saveEdit(id, e.target.value);
        } else if (e.key === "Escape") {
          this.cancelEdit();
        }
      }
    });

    // 편집 입력 필드 blur 이벤트 처리
    this.todoList.addEventListener(
      "blur",
      (e) => {
        if (e.target.dataset.action === "edit-input") {
          const id = e.target.dataset.id;
          this.saveEdit(id, e.target.value);
        }
      },
      true
    );
  }

  updateStats() {
    const total = this.todos.length;
    const active = this.todos.filter((todo) => !todo.completed).length;
    const completed = this.todos.filter((todo) => todo.completed).length;

    this.totalCount.textContent = total;
    this.activeCount.textContent = active;
    this.completedCount.textContent = completed;
  }

  updateEmptyStateMessage() {
    const emptyState = this.emptyState;
    const icon = emptyState.querySelector("i");
    const title = emptyState.querySelector("h3");
    const message = emptyState.querySelector("p");

    switch (this.currentFilter) {
      case "active":
        icon.className = "fas fa-clock";
        title.textContent = "진행중인 할일이 없습니다";
        message.textContent = "모든 할일을 완료했거나 새로운 할일을 추가해보세요!";
        break;
      case "completed":
        icon.className = "fas fa-check-circle";
        title.textContent = "완료된 할일이 없습니다";
        message.textContent = "완료한 할일이 여기에 표시됩니다.";
        break;
      default:
        icon.className = "fas fa-clipboard-list";
        title.textContent = "할일이 없습니다";
        message.textContent = "새로운 할일을 추가해보세요!";
    }
  }

  escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  showNotification(message, type = "info") {
    // 간단한 알림 시스템
    const notification = document.createElement("div");
    notification.className = `notification notification-${type}`;
    notification.textContent = message;

    // 스타일 적용
    Object.assign(notification.style, {
      position: "fixed",
      top: "20px",
      right: "20px",
      padding: "15px 20px",
      borderRadius: "8px",
      color: "white",
      fontWeight: "500",
      zIndex: "1000",
      transform: "translateX(100%)",
      transition: "transform 0.3s ease",
      maxWidth: "300px",
      wordWrap: "break-word",
    });

    // 타입별 색상
    const colors = {
      success: "#28a745",
      warning: "#ffc107",
      info: "#17a2b8",
      error: "#dc3545",
    };
    notification.style.backgroundColor = colors[type] || colors.info;

    document.body.appendChild(notification);

    // 애니메이션
    setTimeout(() => {
      notification.style.transform = "translateX(0)";
    }, 100);

    // 3초 후 제거
    setTimeout(() => {
      notification.style.transform = "translateX(100%)";
      setTimeout(() => {
        if (notification.parentNode) {
          notification.parentNode.removeChild(notification);
        }
      }, 300);
    }, 3000);
  }

  // 스크롤을 맨 위로 이동
  scrollToTop() {
    if (this.todoList) {
      this.todoList.scrollTop = 0;
    }
  }

  // 키보드 단축키
  bindKeyboardShortcuts() {
    document.addEventListener("keydown", (e) => {
      // Ctrl/Cmd + Enter로 빠른 추가
      if ((e.ctrlKey || e.metaKey) && e.key === "Enter") {
        this.todoInput.focus();
      }

      // ESC로 편집 취소
      if (e.key === "Escape" && this.editingId) {
        this.cancelEdit();
      }
    });
  }
}

// 앱 초기화
const app = new TodoApp();
app.bindKeyboardShortcuts();

// 전역 스코프에 app 노출 (HTML onclick에서 접근 가능하도록)
window.app = app;

// 페이지 로드 시 포커스
window.addEventListener("load", () => {
  app.todoInput.focus();
});
