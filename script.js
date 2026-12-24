const STAGES = ["Бэклог","Бизнес-анализ","Системный анализ","Согласование","Разработка","Тестирование","Релиз"];
const SUPABASE_URL = "https://wqmmykqirqhahifipspx.supabase.co";
const SUPABASE_PUBLISHABLE_KEY = "sb_publishable_hCjelXV3N6uBbCOFPyXj7Q_grVYCnkt";

if (!window.supabase) {
  document.body.innerHTML = "<p style='padding:24px;font-family:system-ui'>Не удалось загрузить библиотеку Supabase. Обновите страницу или проверьте подключение к интернету.</p>";
  throw new Error("Supabase JS library is unavailable");
}

const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY);
const $ = id => document.getElementById(id);
const board = $("board"), dialog = $("taskDialog"), form = $("taskForm");
let tasks = [], draggedId = null, currentUser = null, isSignUp = false, busy = false;

function escapeHtml(value = "") {
  return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function setAuthMessage(message = "", isError = false) {
  const el = $("authMessage");
  el.textContent = message;
  el.classList.toggle("error", isError);
}
function setAuthBusy(value) {
  busy = value;
  $("authSubmit").disabled = value;
  $("authSubmit").textContent = value ? "Подождите…" : (isSignUp ? "Создать аккаунт" : "Войти");
}
function showUser(user) {
  currentUser = user;
  $("authPanel").hidden = !!user;
  $("appContent").hidden = !user;
  $("addTaskBtn").hidden = !user;
  $("logoutBtn").hidden = !user;
  $("userInfo").hidden = !user;
  $("userInfo").textContent = user ? user.email : "";
}
function normalizeTask(row) {
  return {
    id: row.id,
    name: row.title || "",
    description: row.description || "",
    company: row.company || "",
    labels: Array.isArray(row.labels) ? row.labels : [],
    priority: row.priority || "Средний",
    stage: STAGES.includes(row.stage) ? row.stage : "Бэклог"
  };
}
function showAppError(message) {
  let el = $("appMessage");
  if (!el) {
    el = document.createElement("p");
    el.id = "appMessage";
    el.className = "app-message";
    $("appContent").prepend(el);
  }
  el.textContent = message;
}
function clearAppError() {
  const el = $("appMessage");
  if (el) el.remove();
}
async function loadTasks() {
  if (!currentUser) return;
  const { data, error } = await supabaseClient
    .from("tasks")
    .select("id,owner_id,title,description,company,labels,priority,stage,created_at,updated_at")
    .eq("owner_id", currentUser.id)
    .order("created_at", { ascending: true });

  if (error) {
    showAppError("Не удалось загрузить задачи из Supabase: " + error.message);
    return;
  }
  tasks = (data || []).map(normalizeTask);
  render();
}
function render() {
  if (!currentUser) return;
  clearAppError();
  const query = $("searchInput").value.trim().toLowerCase();
  board.innerHTML = "";

  STAGES.forEach(stage => {
    const stageTasks = tasks.filter(t =>
      t.stage === stage &&
      (!query || [t.name, t.description, t.company, ...t.labels].join(" ").toLowerCase().includes(query))
    );
    const col = document.createElement("section");
    col.className = "column";
    col.dataset.stage = stage;
    col.innerHTML = `<div class="column-head"><h2>${escapeHtml(stage)}</h2><span class="count">${stageTasks.length}</span></div><div class="task-list">${stageTasks.length ? stageTasks.map(taskCard).join("") : '<div class="empty">Перетащите сюда задачу</div>'}</div>`;
    col.addEventListener("dragover", e => { e.preventDefault(); col.classList.add("drag-over"); });
    col.addEventListener("dragleave", e => { if (!col.contains(e.relatedTarget)) col.classList.remove("drag-over"); });
    col.addEventListener("drop", async e => {
      e.preventDefault();
      col.classList.remove("drag-over");
      if (draggedId) await moveTask(draggedId, stage);
    });
    board.appendChild(col);
  });

  board.querySelectorAll(".task").forEach(card => {
    card.addEventListener("dragstart", () => { draggedId = card.dataset.id; card.classList.add("dragging"); });
    card.addEventListener("dragend", () => { draggedId = null; card.classList.remove("dragging"); });
  });
  board.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openEdit(b.dataset.edit)));
  board.querySelectorAll("[data-delete]").forEach(b => b.addEventListener("click", () => deleteTask(b.dataset.delete)));
  board.querySelectorAll("[data-move]").forEach(s => s.addEventListener("change", () => moveTask(s.dataset.move, s.value)));
  updateSummary();
}
function taskCard(t) {
  const tags = [t.company, ...t.labels].filter(Boolean);
  const priorityClass = t.priority === "Критический" ? "critical" :
    t.priority === "Высокий" ? "high" : t.priority === "Низкий" ? "low" : "medium";
  return `<article class="task" draggable="true" data-id="${escapeHtml(t.id)}">
    <div class="task-topline"><span class="priority priority-${priorityClass}">${escapeHtml(t.priority)}</span></div>
    <h3>${escapeHtml(t.name)}</h3>
    ${t.description ? `<p>${escapeHtml(t.description)}</p>` : ""}
    ${tags.length ? `<div class="task-tags">${tags.map(tag => `<span class="task-tag">${escapeHtml(tag)}</span>`).join("")}</div>` : ""}
    <div class="task-foot">
      <select class="stage-select" aria-label="Изменить этап" data-move="${escapeHtml(t.id)}">${STAGES.map(s => `<option ${s === t.stage ? "selected" : ""} value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("")}</select>
      <div class="task-actions">
        <button type="button" title="Редактировать" aria-label="Редактировать" data-edit="${escapeHtml(t.id)}">✎</button>
        <button type="button" title="Удалить" aria-label="Удалить" data-delete="${escapeHtml(t.id)}">×</button>
      </div>
    </div>
  </article>`;
}
function updateSummary() {
  const done = tasks.filter(t => t.stage === "Релиз").length;
  const active = tasks.filter(t => !["Бэклог", "Релиз"].includes(t.stage)).length;
  const percent = tasks.length ? Math.round(done / tasks.length * 100) : 0;
  $("totalCount").textContent = tasks.length;
  $("activeCount").textContent = active;
  $("doneCount").textContent = done;
  $("progressLabel").textContent = percent + "%";
  $("progressBar").style.width = percent + "%";
}
function openNew() {
  form.reset();
  $("taskId").value = "";
  $("dialogTitle").textContent = "Новая задача";
  $("taskPriority").value = "Средний";
  $("taskStage").value = "Бэклог";
  dialog.showModal();
  $("taskName").focus();
}
function openEdit(id) {
  const t = tasks.find(x => x.id === id);
  if (!t) return;
  $("taskId").value = t.id;
  $("taskName").value = t.name;
  $("taskDescription").value = t.description;
  $("taskCompany").value = t.company;
  $("taskLabels").value = t.labels.join(", ");
  $("taskPriority").value = t.priority;
  $("taskStage").value = t.stage;
  $("dialogTitle").textContent = "Редактировать задачу";
  dialog.showModal();
  $("taskName").focus();
}
async function moveTask(id, stage) {
  if (!currentUser || !STAGES.includes(stage)) return;
  const { error } = await supabaseClient.from("tasks")
    .update({ stage, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("owner_id", currentUser.id);

  if (error) {
    showAppError("Не удалось изменить этап: " + error.message);
    await loadTasks();
    return;
  }
  const task = tasks.find(x => x.id === id);
  if (task) task.stage = stage;
  render();
}
async function deleteTask(id) {
  const task = tasks.find(x => x.id === id);
  if (!task || !currentUser) return;
  if (!confirm(`Удалить задачу «${task.name}»?`)) return;

  const { error } = await supabaseClient.from("tasks")
    .delete()
    .eq("id", id)
    .eq("owner_id", currentUser.id);

  if (error) {
    showAppError("Не удалось удалить задачу: " + error.message);
    return;
  }
  tasks = tasks.filter(x => x.id !== id);
  render();
}

$("taskStage").innerHTML = STAGES.map(s => `<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
$("addTaskBtn").addEventListener("click", openNew);
$("closeDialog").addEventListener("click", () => dialog.close());
$("cancelBtn").addEventListener("click", () => dialog.close());
$("searchInput").addEventListener("input", render);

$("authModeBtn").addEventListener("click", () => {
  isSignUp = !isSignUp;
  $("authTitle").textContent = isSignUp ? "Создание аккаунта" : "Вход в Kanban-доску";
  $("authDescription").textContent = isSignUp
    ? "Создай аккаунт, чтобы сохранять задачи в облаке."
    : "Войди, чтобы видеть и сохранять свои задачи в облачной базе данных.";
  $("authModeBtn").textContent = isSignUp ? "Уже есть аккаунт? Войти" : "Создать аккаунт";
  $("authPassword").autocomplete = isSignUp ? "new-password" : "current-password";
  setAuthMessage();
  setAuthBusy(false);
});

$("authForm").addEventListener("submit", async e => {
  e.preventDefault();
  if (busy) return;
  const email = $("authEmail").value.trim();
  const password = $("authPassword").value;
  setAuthBusy(true);
  setAuthMessage();

  try {
    const { data, error } = isSignUp
      ? await supabaseClient.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: location.origin + location.pathname }
        })
      : await supabaseClient.auth.signInWithPassword({ email, password });

    if (error) throw error;
    if (isSignUp && !data.session) {
      setAuthMessage("Аккаунт создан. Проверь почту и подтверди адрес, затем войди.");
    } else {
      setAuthMessage("Вход выполнен. Загружаю доску…");
    }
  } catch (error) {
    setAuthMessage(error.message || "Ошибка авторизации.", true);
  } finally {
    setAuthBusy(false);
  }
});

$("logoutBtn").addEventListener("click", async () => {
  const { error } = await supabaseClient.auth.signOut();
  if (error) {
    showAppError("Не удалось выйти: " + error.message);
    return;
  }
  tasks = [];
  showUser(null);
  board.innerHTML = "";
});

form.addEventListener("submit", async e => {
  e.preventDefault();
  if (!currentUser) return;

  const id = $("taskId").value;
  const payload = {
    title: $("taskName").value.trim(),
    description: $("taskDescription").value.trim(),
    company: $("taskCompany").value.trim(),
    labels: $("taskLabels").value.split(",").map(x => x.trim()).filter(Boolean),
    priority: $("taskPriority").value,
    stage: $("taskStage").value,
    updated_at: new Date().toISOString()
  };

  if (!payload.title || !STAGES.includes(payload.stage)) return;
  $("saveTaskBtn").disabled = true;

  try {
    let result;
    if (id) {
      result = await supabaseClient.from("tasks")
        .update(payload)
        .eq("id", id)
        .eq("owner_id", currentUser.id)
        .select("id,owner_id,title,description,company,labels,priority,stage,created_at,updated_at")
        .single();
    } else {
      result = await supabaseClient.from("tasks")
        .insert({ ...payload, owner_id: currentUser.id })
        .select("id,owner_id,title,description,company,labels,priority,stage,created_at,updated_at")
        .single();
    }

    if (result.error) throw result.error;
    const savedTask = normalizeTask(result.data);
    if (id) tasks = tasks.map(t => t.id === id ? savedTask : t);
    else tasks.push(savedTask);
    render();
    dialog.close();
  } catch (error) {
    showAppError("Не удалось сохранить задачу: " + error.message);
  } finally {
    $("saveTaskBtn").disabled = false;
  }
});

supabaseClient.auth.onAuthStateChange((_event, session) => {
  const user = session?.user || null;
  showUser(user);
  if (user) setTimeout(() => loadTasks(), 0);
  else {
    tasks = [];
    if (board) board.innerHTML = "";
  }
});

(async function init() {
  showUser(null);
  const { data, error } = await supabaseClient.auth.getSession();
  if (error) {
    setAuthMessage("Ошибка проверки сессии: " + error.message, true);
    return;
  }
  if (data.session?.user) {
    showUser(data.session.user);
    await loadTasks();
  }
})();
