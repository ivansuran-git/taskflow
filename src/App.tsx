import { FormEvent, useEffect, useMemo, useState } from 'react'
import type { Filter, Priority, Task } from './types'

const STORAGE_KEY = 'taskflow.tasks'

const starterTasks: Task[] = [
  {
    id: 'welcome-1',
    title: 'Preskúmať aplikáciu TaskFlow',
    note: 'Vyskúšaj filtre, priority a označenie dokončenej úlohy.',
    category: 'Osobné',
    project: 'TaskFlow',
    assignees: [],
    completed: false,
    priority: 'high',
    dueDate: '',
    createdAt: new Date().toISOString(),
  },
  {
    id: 'welcome-2',
    title: 'Pridať svoju prvú úlohu',
    note: '',
    category: 'Práca',
    project: 'TaskFlow',
    assignees: [],
    completed: false,
    priority: 'medium',
    dueDate: '',
    createdAt: new Date().toISOString(),
  },
]

const priorityLabels: Record<Priority, string> = {
  low: 'Nízka',
  medium: 'Stredná',
  high: 'Vysoká',
}

const categories = ['Práca', 'Osobné', 'Nákupy', 'Zdravie', 'Štúdium']

function readTasks(): Task[] {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (!stored) return starterTasks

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
    return starterTasks
  }
}

function App() {
  const [tasks, setTasks] = useState<Task[]>(readTasks)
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
    localStorage.setItem(STORAGE_KEY, JSON.stringify(tasks))
  }, [tasks])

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

  const projects = useMemo(
    () =>
      Array.from(new Set(tasks.map((task) => task.project))).sort((a, b) =>
        a.localeCompare(b, 'sk'),
      ),
    [tasks],
  )

  const completedCount = tasks.filter((task) => task.completed).length
  const progress = tasks.length
    ? Math.round((completedCount / tasks.length) * 100)
    : 0

  function addTask(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const cleanTitle = title.trim()
    if (!cleanTitle) return

    setTasks((current) => [
      {
        id: crypto.randomUUID(),
        title: cleanTitle,
        note: note.trim(),
        category,
        project: project.trim() || 'Bez projektu',
        assignees: assignees
          .split(',')
          .map((person) => person.trim())
          .filter(Boolean),
        completed: false,
        priority,
        dueDate,
        createdAt: new Date().toISOString(),
      },
      ...current,
    ])
    setTitle('')
    setNote('')
    setCategory('Osobné')
    setProject('')
    setAssignees('')
    setDueDate('')
    setPriority('medium')
  }

  function toggleTask(id: string) {
    setTasks((current) =>
      current.map((task) =>
        task.id === id ? { ...task, completed: !task.completed } : task,
      ),
    )
  }

  function removeTask(id: string) {
    setTasks((current) => current.filter((task) => task.id !== id))
    if (editingId === id) setEditingId(null)
  }

  function startEditing(task: Task) {
    setEditingId(task.id)
    setEditTitle(task.title)
    setEditNote(task.note)
    setEditCategory(task.category)
    setEditProject(task.project)
    setEditAssignees(task.assignees.join(', '))
  }

  function saveTask(id: string) {
    const cleanTitle = editTitle.trim()
    if (!cleanTitle) return

    setTasks((current) =>
      current.map((task) =>
        task.id === id
          ? {
              ...task,
              title: cleanTitle,
              note: editNote.trim(),
              category: editCategory,
              project: editProject.trim() || 'Bez projektu',
              assignees: editAssignees
                .split(',')
                .map((person) => person.trim())
                .filter(Boolean),
            }
          : task,
      ),
    )
    setEditingId(null)
  }

  function clearCompleted() {
    setTasks((current) => current.filter((task) => !task.completed))
  }

  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="TaskFlow domov">
          <span className="brand-mark">T</span>
          <span>TaskFlow</span>
        </a>
        <p>Dnes je dobrý deň niečo dokončiť.</p>
      </header>

      <main>
        <section className="hero">
          <div>
            <span className="eyebrow">Tvoj osobný priestor</span>
            <h1>Čo dnes zvládneme?</h1>
            <p className="hero-copy">
              Zachyť úlohy, vyber priority a sleduj svoj pokrok bez zbytočného
              chaosu.
            </p>
          </div>

          <div className="progress-card">
            <div className="progress-copy">
              <span>Dnešný pokrok</span>
              <strong>{progress}%</strong>
            </div>
            <div
              className="progress-track"
              role="progressbar"
              aria-valuenow={progress}
              aria-valuemin={0}
              aria-valuemax={100}
            >
              <span style={{ width: `${progress}%` }} />
            </div>
            <small>
              {completedCount} z {tasks.length} úloh dokončených
            </small>
          </div>
        </section>

        <section className="workspace">
          <form className="task-form" onSubmit={addTask}>
            <label htmlFor="task-title">Nová úloha</label>
            <div className="title-row">
              <input
                id="task-title"
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="Čo potrebuješ urobiť?"
                autoComplete="off"
              />
              <button type="submit">Pridať úlohu</button>
            </div>
            <div className="form-options">
              <label>
                Priorita
                <select
                  value={priority}
                  onChange={(event) =>
                    setPriority(event.target.value as Priority)
                  }
                >
                  <option value="low">Nízka</option>
                  <option value="medium">Stredná</option>
                  <option value="high">Vysoká</option>
                </select>
              </label>
              <label>
                Termín
                <input
                  type="date"
                  value={dueDate}
                  onChange={(event) => setDueDate(event.target.value)}
                />
              </label>
              <label>
                Kategória
                <select
                  value={category}
                  onChange={(event) => setCategory(event.target.value)}
                >
                  {categories.map((item) => (
                    <option key={item}>{item}</option>
                  ))}
                </select>
              </label>
            </div>
            <label className="note-field">
              Poznámka
              <textarea
                value={note}
                onChange={(event) => setNote(event.target.value)}
                placeholder="Doplň podrobnosti, odkaz alebo krátku pripomienku…"
                rows={2}
              />
            </label>
            <div className="details-grid">
              <label>
                Projekt
                <input
                  value={project}
                  onChange={(event) => setProject(event.target.value)}
                  placeholder="Napr. Redizajn webu"
                  list="project-options"
                />
              </label>
              <label>
                Priradené osoby
                <input
                  value={assignees}
                  onChange={(event) => setAssignees(event.target.value)}
                  placeholder="Jana, Peter, Martin"
                />
              </label>
              <datalist id="project-options">
                {projects.map((item) => (
                  <option key={item} value={item} />
                ))}
              </datalist>
            </div>
          </form>

          <div className="toolbar">
            <div className="filters" aria-label="Filtrovanie úloh">
              {(['all', 'active', 'completed'] as Filter[]).map((item) => (
                <button
                  className={filter === item ? 'active' : ''}
                  key={item}
                  onClick={() => setFilter(item)}
                  type="button"
                >
                  {item === 'all'
                    ? 'Všetky'
                    : item === 'active'
                      ? 'Aktívne'
                      : 'Hotové'}
                </button>
              ))}
            </div>
            <input
              className="search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Hľadať úlohu…"
              aria-label="Hľadať úlohu"
            />
            <select
              className="project-filter"
              value={projectFilter}
              onChange={(event) => setProjectFilter(event.target.value)}
              aria-label="Filtrovať podľa projektu"
            >
              <option value="all">Všetky projekty</option>
              {projects.map((item) => (
                <option key={item} value={item}>
                  {item}
                </option>
              ))}
            </select>
          </div>

          <div className="list-heading">
            <h2>Moje úlohy</h2>
            <span>{visibleTasks.length}</span>
          </div>

          {visibleTasks.length > 0 ? (
            <ul className="task-list">
              {visibleTasks.map((task) => (
                <li className={task.completed ? 'completed' : ''} key={task.id}>
                  {editingId === task.id ? (
                    <form
                      className="edit-form"
                      onSubmit={(event) => {
                        event.preventDefault()
                        saveTask(task.id)
                      }}
                    >
                      <input
                        value={editTitle}
                        onChange={(event) => setEditTitle(event.target.value)}
                        aria-label="Názov úlohy"
                        autoFocus
                      />
                      <textarea
                        value={editNote}
                        onChange={(event) => setEditNote(event.target.value)}
                        placeholder="Poznámka"
                        rows={2}
                      />
                      <div className="edit-details">
                        <input
                          value={editProject}
                          onChange={(event) =>
                            setEditProject(event.target.value)
                          }
                          placeholder="Projekt"
                          aria-label="Projekt"
                          list="project-options"
                        />
                        <input
                          value={editAssignees}
                          onChange={(event) =>
                            setEditAssignees(event.target.value)
                          }
                          placeholder="Osoby oddelené čiarkou"
                          aria-label="Priradené osoby"
                        />
                      </div>
                      <div className="edit-actions">
                        <select
                          value={editCategory}
                          onChange={(event) =>
                            setEditCategory(event.target.value)
                          }
                          aria-label="Kategória"
                        >
                          {categories.map((item) => (
                            <option key={item}>{item}</option>
                          ))}
                        </select>
                        <button className="save" type="submit">
                          Uložiť
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                        >
                          Zrušiť
                        </button>
                      </div>
                    </form>
                  ) : (
                    <>
                      <button
                        className="check"
                        onClick={() => toggleTask(task.id)}
                        type="button"
                        aria-label={
                          task.completed
                            ? `Označiť ${task.title} ako aktívnu`
                            : `Dokončiť ${task.title}`
                        }
                      >
                        {task.completed ? '✓' : ''}
                      </button>
                      <div className="task-content">
                        <strong>{task.title}</strong>
                        {task.note && <p>{task.note}</p>}
                        <div className="task-meta">
                          <span className="project">◆ {task.project}</span>
                          <span className="category">{task.category}</span>
                          <span className={`priority ${task.priority}`}>
                            {priorityLabels[task.priority]}
                          </span>
                          {task.dueDate && (
                            <span>
                              Termín{' '}
                              {new Intl.DateTimeFormat('sk-SK').format(
                                new Date(`${task.dueDate}T12:00:00`),
                              )}
                            </span>
                          )}
                        </div>
                        {task.assignees.length > 0 && (
                          <div className="assignees" aria-label="Priradené osoby">
                            {task.assignees.map((person) => (
                              <span key={person} title={person}>
                                {person
                                  .split(' ')
                                  .map((part) => part[0])
                                  .join('')
                                  .slice(0, 2)
                                  .toLocaleUpperCase('sk')}
                              </span>
                            ))}
                            <small>{task.assignees.join(', ')}</small>
                          </div>
                        )}
                      </div>
                      <div className="task-actions">
                        <button
                          className="edit"
                          onClick={() => startEditing(task)}
                          type="button"
                        >
                          Upraviť
                        </button>
                        <button
                          className="delete"
                          onClick={() => removeTask(task.id)}
                          type="button"
                          aria-label={`Odstrániť ${task.title}`}
                        >
                          Odstrániť
                        </button>
                      </div>
                    </>
                  )}
                </li>
              ))}
            </ul>
          ) : (
            <div className="empty-state">
              <span>✓</span>
              <h3>Všetko je vybavené</h3>
              <p>Pridaj novú úlohu alebo zmeň nastavený filter.</p>
            </div>
          )}

          {completedCount > 0 && (
            <button
              className="clear-button"
              type="button"
              onClick={clearCompleted}
            >
              Vymazať dokončené úlohy
            </button>
          )}
        </section>
      </main>

      <footer>TaskFlow · Malé kroky, veľký pokrok.</footer>
    </div>
  )
}

export default App
