export type Priority = 'low' | 'medium' | 'high'
export type Filter = 'all' | 'active' | 'completed'

export interface Task {
  id: string
  title: string
  note: string
  category: string
  project: string
  assignees: string[]
  completed: boolean
  priority: Priority
  dueDate: string
  createdAt: string
}
