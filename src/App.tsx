import { FormEvent, useEffect, useMemo, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from './supabase'
import type { Filter, Priority, Task } from './types'

const STORAGE_KEY = 'taskflow.tasks'
const categories = ['Práca', 'Osobné', 'Nákupy', 'Zdravie', 'Štúdium']
const priorityLabels: Record<Priority, string> = {
  low: 'Nízka',
  medium: 'Stredná',
  high: 'Vysoká',
}

interface TaskRow {
  id: string
  user_id: string
  title: string
  note: string
  category: string
  project: string
  assignees: string[]
  completed: boolean
  priority: Priority
  due_date: string | null
  created_at: string
}

function readLocalTasks(): Task[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return []
    return (JSON.parse(stored) as Partial<Task>[]).map((task) => ({
      id: task.id ?? crypto.randomUUID(),
      title: task.title ?? 'Bez názvu',
      note: task.note ?? '',
      category: task.category ?? 'Osobné',
      project: task.project ?? 'Bez projektu',
      assignees: Array.isArray(task.assignees) ? task.assignees : [],
      completed: task.completed ?? false,
      priority: task.priority ?? 'medium',
      dueDate: task.dueDate ?? '',
      createdAt: task.createdAt ?? new Date().toISOString(),
    }))
  } catch {
    return []
  }
}

function fromRow(row: TaskRow): Task {
  return {
    id: row.id,
    title: row.title,
    note: row.note,
    category: row.category,
    project: row.project,
    assignees: row.assignees,
    completed: row.completed,
    priority: row.priority,
    dueDate: row.due_date ?? '',
    createdAt: row.created_at,
  }
}

function toRow(task: Task, userId: string): TaskRow {
  return {
    id: task.id,
    user_id: userId,
    title: task.title,
    note: task.note,
    category: task.category,
    project: task.project,
    assignees: task.assignees,
    completed: task.completed,
    priority: task.priority,
    due_date: task.dueDate || null,
    created_at: task.createdAt,
  }
}

function AuthScreen() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'login' | 'register'>('login')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setMessage('')

    const result =
      mode === 'login'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({
            email,
            password,
            options: { emailRedirectTo: window.location.origin },
          })

    if (result.error) setMessage(result.error.message)
    else if (mode === 'register' && !result.data.session) {
      setMessage('Skontroluj e-mail a potvrď registráciu.')
    }
    setBusy(false)
  }

  return (
    <main className="auth-page">
      <section className="auth-card">
        <a className="brand auth-brand" href="#" aria-label="TaskFlow domov">
          <span className="brand-mark">T</span>
          <span>TaskFlow</span>
        </a>
        <span className="eyebrow">Úlohy na každom zariadení</span>
        <h1>{mode === 'login' ? 'Vitaj späť.' : 'Vytvor si účet.'}</h1>
        <p>
          Prihlás sa, aby sa tvoje úlohy bezpečne synchronizovali medzi PC,
          tabletom a telefónom.
        </p>
        <form onSubmit={submit}>
          <label>
            E-mail
            <input
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="email"
              required
            />
          </label>
          <label>
            Heslo
            <input
              type="password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
              minLength={6}
              required
            />
          </label>
          {message && <p className="auth-message">{message}</p>}
          <button className="primary-button" disabled={busy} type="submit">
            {busy
              ? 'Pracujem…'
              : mode === 'login'
                ? 'Prihlásiť sa'
                : 'Registrovať sa'}
          </button>
        </form>
        <button
          className="mode-button"
          type="button"
          onClick={() => {
            setMode((current) => (current === 'login' ? 'register' : 'login'))
            setMessage('')
          }}
        >
          {mode === 'login'
            ? 'Nemáš účet? Zaregistruj sa'
            : 'Už máš účet? Prihlás sa'}
        </button>
      </section>
    </main>
  )
}

function TaskApp({ session }: { session: Session }) {
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [note, setNote] = useState('')
  const [category, setCategory] = useState('Osobné')
  const [project, setProject] = useState('')
  const [assignees, setAssignees] = useState('')
  const [priority, setPriority] = useState<Priority>('medium')
  const [dueDate, setDueDate] = useState('')
  const [filter, setFilter] = useState<Filter>('all')
  const [query, setQuery] = useState('')
  const [projectFilter, setProjectFilter] = useState('all')
  const [editingId, setEditingId] = useState<string | null>(null)
  const [editTitle, setEditTitle] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editCategory, setEditCategory] = useState('Osobné')
  const [editProject, setEditProject] = useState('')
  const [editAssignees, setEditAssignees] = useState('')

  useEffect(() => {
    async function loadTasks() {
      setLoading(true)
      const { data, error: loadError } = await supabase
        .from('tasks')
        .select('*')
        .order('created_at', { ascending: false })

      if (loadError) {
        setError(loadError.message)
        setLoading(false)
        return
      }

      const remoteTasks = (data as TaskRow[]).map(fromRow)
      if (remoteTasks.length === 0) {
        const localTasks = readLocalTasks()
        if (localTasks.length > 0) {
          const { data: imported, error: importError } = await supabase
            .from('tasks')
            .insert(localTasks.map((task) => toRow(task, session.user.id)))
            .select()
          if (!importError && imported) {
            setTasks((imported as TaskRow[]).map(fromRow))
            localStorage.removeItem(STORAGE_KEY)
          } else {
            setError(importError?.message ?? '')
          }
        } else setTasks([])
      } else {
        setTasks(remoteTasks)
      }
      setLoading(false)
    }

    void loadTasks()
  }, [session.user.id])

  const projects = useMemo(
    () =>
      Array.from(new Set(tasks.map((task) => task.project))).sort((a, b) =>
        a.localeCompare(b, 'sk'),
      ),
    [tasks],
  )

  const visibleTasks = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase('sk')
    return tasks
      .filter(
        (task) => projectFilter === 'all' || task.project === projectFilter,
      )
      .filter((task) => {
        if (filter === 'active') return !task.completed
        if (filter === 'completed') return task.completed
        return true
      })
      .filter((task) =>
        [task.title, task.note, task.category, task.project, ...task.assignees]
          .join(' ')
          .toLocaleLowerCase('sk')
          .includes(normalizedQuery),
      )
      .sort((a, b) => Number(a.completed) - Number(b.completed))
  }, [tasks, filter, query, projectFilter])

  const completedCount = tasks.filter((task) => task.completed).length
  const progress = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0

  async function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) return
    setError('')
    const task: Task = {
      id: crypto.randomUUID(),
      title: cleanTitle,
      note: note.trim(),
      category,
      project: project.trim() || 'Bez projektu',
      assignees: assignees.split(',').map((p) => p.trim()).filter(Boolean),
      completed: false,
      priority,
      dueDate,
      createdAt: new Date().toISOString(),
    }
    const { error: insertError } = await supabase
      .from('tasks')
      .insert(toRow(task, session.user.id))
    if (insertError) return setError(insertError.message)
    setTasks((current) => [task, ...current])
    setTitle('')
    setNote('')
    setCategory('Osobné')
    setProject('')
    setAssignees('')
    setDueDate('')
    setPriority('medium')
  }

  async function toggleTask(task: Task) {
    const completed = !task.completed
    const { error: updateError } = await supabase
      .from('tasks')
      .update({ completed })
      .eq('id', task.id)
    if (updateError) return setError(updateError.message)
    setTasks((current) =>
      current.map((item) =>
        item.id === task.id ? { ...item, completed } : item,
      ),
    )
  }

  async function removeTask(id: string) {
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .eq('id', id)
    if (deleteError) return setError(deleteError.message)
    setTasks((current) => current.filter((task) => task.id !== id))
  }

  function startEditing(task: Task) {
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditNote(task.note)
    setEditCategory(task.category)
    setEditProject(task.project)
    setEditAssignees(task.assignees.join(', '))
  }

  async function saveTask(id: string) {
    const cleanTitle = editTitle.trim()
    if (!cleanTitle) return
    const changes = {
      title: cleanTitle,
      note: editNote.trim(),
      category: editCategory,
      project: editProject.trim() || 'Bez projektu',
      assignees: editAssignees.split(',').map((p) => p.trim()).filter(Boolean),
    }
    const { error: updateError } = await supabase
      .from('tasks')
      .update(changes)
      .eq('id', id)
    if (updateError) return setError(updateError.message)
    setTasks((current) =>
      current.map((task) => (task.id === id ? { ...task, ...changes } : task)),
    )
    setEditingId(null)
  }

  async function clearCompleted() {
    const completedIds = tasks.filter((task) => task.completed).map((task) => task.id)
    if (completedIds.length === 0) return
    const { error: deleteError } = await supabase
      .from('tasks')
      .delete()
      .in('id', completedIds)
    if (deleteError) return setError(deleteError.message)
    setTasks((current) => current.filter((task) => !task.completed))
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="TaskFlow domov">
          <span className="brand-mark">T</span><span>TaskFlow</span>
        </a>
        <div className="account">
          <span>{session.user.email}</span>
          <button type="button" onClick={() => void supabase.auth.signOut()}>
            Odhlásiť
          </button>
        </div>
      </header>
      <main>
        <section className="hero">
          <div>
            <span className="eyebrow">Tvoj synchronizovaný priestor</span>
            <h1>Čo dnes zvládneme?</h1>
            <p className="hero-copy">Úlohy máš bezpečne dostupné na každom zariadení.</p>
          </div>
          <div className="progress-card">
            <div className="progress-copy"><span>Celkový pokrok</span><strong>{progress}%</strong></div>
            <div className="progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${progress}%` }} />
            </div>
            <small>{completedCount} z {tasks.length} úloh dokončených</small>
          </div>
        </section>
        <section className="workspace">
          {error && <div className="error-banner">{error}</div>}
          <form className="task-form" onSubmit={addTask}>
            <label htmlFor="task-title">Nová úloha</label>
            <div className="title-row">
              <input id="task-title" value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Čo potrebuješ urobiť?" />
              <button type="submit">Pridať úlohu</button>
            </div>
            <div className="form-options">
              <label>Priorita<select value={priority} onChange={(e) => setPriority(e.target.value as Priority)}><option value="low">Nízka</option><option value="medium">Stredná</option><option value="high">Vysoká</option></select></label>
              <label>Termín<input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} /></label>
              <label>Kategória<select value={category} onChange={(e) => setCategory(e.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select></label>
            </div>
            <label className="note-field">Poznámka<textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Doplň podrobnosti…" rows={2} /></label>
            <div className="details-grid">
              <label>Projekt<input value={project} onChange={(e) => setProject(e.target.value)} placeholder="Napr. Redizajn webu" list="project-options" /></label>
              <label>Priradené osoby<input value={assignees} onChange={(e) => setAssignees(e.target.value)} placeholder="Jana, Peter, Martin" /></label>
              <datalist id="project-options">{projects.map((item) => <option key={item} value={item} />)}</datalist>
            </div>
          </form>
          <div className="toolbar">
            <div className="filters">{(['all', 'active', 'completed'] as Filter[]).map((item) => <button className={filter === item ? 'active' : ''} key={item} onClick={() => setFilter(item)} type="button">{item === 'all' ? 'Všetky' : item === 'active' ? 'Aktívne' : 'Hotové'}</button>)}</div>
            <input className="search" type="search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Hľadať úlohu…" />
            <select className="project-filter" value={projectFilter} onChange={(e) => setProjectFilter(e.target.value)}><option value="all">Všetky projekty</option>{projects.map((item) => <option key={item}>{item}</option>)}</select>
          </div>
          <div className="list-heading"><h2>Moje úlohy</h2><span>{visibleTasks.length}</span></div>
          {loading ? <div className="empty-state"><p>Načítavam úlohy…</p></div> : visibleTasks.length > 0 ? (
            <ul className="task-list">{visibleTasks.map((task) => (
              <li className={task.completed ? 'completed' : ''} key={task.id}>
                {editingId === task.id ? (
                  <form className="edit-form" onSubmit={(e) => { e.preventDefault(); void saveTask(task.id) }}>
                    <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} autoFocus />
                    <textarea value={editNote} onChange={(e) => setEditNote(e.target.value)} placeholder="Poznámka" rows={2} />
                    <div className="edit-details"><input value={editProject} onChange={(e) => setEditProject(e.target.value)} placeholder="Projekt" /><input value={editAssignees} onChange={(e) => setEditAssignees(e.target.value)} placeholder="Osoby oddelené čiarkou" /></div>
                    <div className="edit-actions"><select value={editCategory} onChange={(e) => setEditCategory(e.target.value)}>{categories.map((item) => <option key={item}>{item}</option>)}</select><button className="save" type="submit">Uložiť</button><button type="button" onClick={() => setEditingId(null)}>Zrušiť</button></div>
                  </form>
                ) : <>
                  <button className="check" onClick={() => void toggleTask(task)} type="button">{task.completed ? '✓' : ''}</button>
                  <div className="task-content"><strong>{task.title}</strong>{task.note && <p>{task.note}</p>}<div className="task-meta"><span className="project">◆ {task.project}</span><span className="category">{task.category}</span><span className={`priority ${task.priority}`}>{priorityLabels[task.priority]}</span>{task.dueDate && <span>Termín {new Intl.DateTimeFormat('sk-SK').format(new Date(`${task.dueDate}T12:00:00`))}</span>}</div>{task.assignees.length > 0 && <div className="assignees">{task.assignees.map((person) => <span key={person}>{person.split(' ').map((part) => part[0]).join('').slice(0, 2).toUpperCase()}</span>)}<small>{task.assignees.join(', ')}</small></div>}</div>
                  <div className="task-actions"><button className="edit" onClick={() => startEditing(task)} type="button">Upraviť</button><button className="delete" onClick={() => void removeTask(task.id)} type="button">Odstrániť</button></div>
                </>}
              </li>
            ))}</ul>
          ) : <div className="empty-state"><span>✓</span><h3>Všetko je vybavené</h3><p>Pridaj novú úlohu alebo zmeň filter.</p></div>}
          {completedCount > 0 && <button className="clear-button" type="button" onClick={() => void clearCompleted()}>Vymazať dokončené úlohy</button>}
        </section>
      </main>
      <footer>TaskFlow · Malé kroky, veľký pokrok.</footer>
    </div>
  )
}

function App() {
  const [session, setSession] = useState<Session | null>(null)
  const [checking, setChecking] = useState(true)

  useEffect(() => {
    void supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setChecking(false)
      const url = new URL(window.location.href)
      if (url.searchParams.has('error')) {
        window.history.replaceState({}, '', window.location.pathname)
      }
    })
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession)
      setChecking(false)
    })
    return () => data.subscription.unsubscribe()
  }, [])

  if (checking) return <main className="auth-page"><p>Načítavam TaskFlow…</p></main>
  return session ? <TaskApp session={session} /> : <AuthScreen />
}

export default App
