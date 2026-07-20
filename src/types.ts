export type Priority = 'low' | 'medium' | 'high'
export type Filter = 'all' | 'active' | 'completed'
export type TaskStatus = 'todo' | 'in_progress' | 'blocked' | 'done'

export interface Task {
  id: string
  title: string
  note: string
  category: string
  project: string
  projectId: string | null
  assignees: string[]
  assignedUserIds: string[]
  completed: boolean
  status: TaskStatus
  priority: Priority
  dueDate: string
  createdAt: string
}

export interface Project {
  id: string
  name: string
  description: string
  ownerId: string
}

export interface ProjectMember {
  userId: string
  email: string
  displayName: string
  role: 'owner' | 'admin' | 'member'
}
