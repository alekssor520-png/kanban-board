const STAGES = ["Бэклог","Бизнес-анализ","Системный анализ","Согласование","Разработка","Тестирование","Релиз"];
const STORAGE_KEY = "project-kanban-board-v1";
const $ = (id) => document.getElementById(id);
const board = $("board"), dialog = $("taskDialog"), form = $("taskForm");
let tasks = loadTasks(), draggedId = null;

function loadTasks(){
  try { const saved = JSON.parse(localStorage.getItem(STORAGE_KEY)); return Array.isArray(saved) ? saved : []; }
  catch { return []; }
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks)); }
function escapeHtml(value=""){ return String(value).replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c])); }
function render(){
  const query = $("searchInput").value.trim().toLowerCase();
  board.innerHTML = "";
  STAGES.forEach((stage,index) => {
    const stageTasks = tasks.filter(t => t.stage === stage && (!query || (t.name+" "+t.description).toLowerCase().includes(query)));
    const col = document.createElement("section");
    col.className = "column"; col.dataset.stage = stage;
    col.innerHTML = `<div class="column-head"><h2>${escapeHtml(stage)}</h2><span class="count">${stageTasks.length}</span></div><div class="task-list">${stageTasks.length ? stageTasks.map(taskCard).join("") : '<div class="empty">Перетащите сюда задачу</div>'}</div>`;
    col.addEventListener("dragover", e => {e.preventDefault(); col.classList.add("drag-over");});
    col.addEventListener("dragleave", e => {if(!col.contains(e.relatedTarget)) col.classList.remove("drag-over");});
    col.addEventListener("drop", e => {e.preventDefault(); col.classList.remove("drag-over"); if(draggedId) moveTask(draggedId,stage);});
    board.appendChild(col);
  });
  board.querySelectorAll(".task").forEach(card => {
    card.addEventListener("dragstart", () => {draggedId=card.dataset.id; card.classList.add("dragging");});
    card.addEventListener("dragend", () => {draggedId=null; card.classList.remove("dragging");});
  });
  board.querySelectorAll("[data-edit]").forEach(b => b.addEventListener("click", () => openEdit(b.dataset.edit)));
  board.querySelectorAll("[data-delete]").forEach(b => b.addEventListener("click", () => deleteTask(b.dataset.delete)));
  board.querySelectorAll("[data-move]").forEach(s => s.addEventListener("change", () => moveTask(s.dataset.move,s.value)));
  updateSummary();
}
function taskCard(t){
  return `<article class="task" draggable="true" data-id="${escapeHtml(t.id)}">
    <h3>${escapeHtml(t.name)}</h3>${t.description ? `<p>${escapeHtml(t.description)}</p>` : ""}
    <div class="task-foot"><select class="stage-select" aria-label="Изменить этап" data-move="${escapeHtml(t.id)}">${STAGES.map(s=>`<option ${s===t.stage?"selected":""} value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("")}</select>
    <div class="task-actions"><button type="button" title="Редактировать" aria-label="Редактировать" data-edit="${escapeHtml(t.id)}">✎</button><button type="button" title="Удалить" aria-label="Удалить" data-delete="${escapeHtml(t.id)}">×</button></div></div></article>`;
}
function updateSummary(){
  const done = tasks.filter(t=>t.stage==="Релиз").length;
  const active = tasks.filter(t=>!["Бэклог","Релиз"].includes(t.stage)).length;
  const percent = tasks.length ? Math.round(done/tasks.length*100) : 0;
  $("totalCount").textContent=tasks.length; $("activeCount").textContent=active; $("doneCount").textContent=done;
  $("progressLabel").textContent=percent+"%"; $("progressBar").style.width=percent+"%";
}
function openNew(){
  form.reset(); $("taskId").value=""; $("dialogTitle").textContent="Новая задача"; $("taskStage").value="Бэклог"; dialog.showModal(); $("taskName").focus();
}
function openEdit(id){
  const t=tasks.find(x=>x.id===id); if(!t) return;
  $("taskId").value=t.id; $("taskName").value=t.name; $("taskDescription").value=t.description||""; $("taskStage").value=t.stage;
  $("dialogTitle").textContent="Редактировать задачу"; dialog.showModal(); $("taskName").focus();
}
function moveTask(id,stage){ const t=tasks.find(x=>x.id===id); if(!t || !STAGES.includes(stage)) return; t.stage=stage; save(); render(); }
function deleteTask(id){ const t=tasks.find(x=>x.id===id); if(!t) return; if(confirm(`Удалить задачу «${t.name}»?`)){tasks=tasks.filter(x=>x.id!==id);save();render();} }
$("taskStage").innerHTML=STAGES.map(s=>`<option value="${escapeHtml(s)}">${escapeHtml(s)}</option>`).join("");
$("addTaskBtn").addEventListener("click",openNew);
$("closeDialog").addEventListener("click",()=>dialog.close());
$("cancelBtn").addEventListener("click",()=>dialog.close());
$("searchInput").addEventListener("input",render);
form.addEventListener("submit",e=>{
  e.preventDefault();
  const id=$("taskId").value, name=$("taskName").value.trim(), description=$("taskDescription").value.trim(), stage=$("taskStage").value;
  if(!name) return;
  if(id){const t=tasks.find(x=>x.id===id);if(t) Object.assign(t,{name,description,stage});}
  else tasks.push({id:crypto.randomUUID ? crypto.randomUUID() : String(Date.now()),name,description,stage});
  save();render();dialog.close();
});
render();