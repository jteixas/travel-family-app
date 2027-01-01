import type {
  ExpenseCategory,
  FinancialType,
  ItineraryState,
  ItineraryType,
  PaymentStatus,
  TaskPriority,
  TaskState,
  TripStatus,
} from '../domain/types.ts'

export const tripStatusLabels: Record<TripStatus, string> = {
  planned: 'Planeada',
  in_progress: 'Em curso',
  completed: 'Concluída',
  cancelled: 'Cancelada',
}

export const itineraryTypeLabels: Record<ItineraryType, string> = {
  flight: 'Voo',
  transport: 'Transporte',
  accommodation: 'Alojamento',
  activity: 'Atividade',
  meal: 'Refeição',
  free_day: 'Dia livre',
  other: 'Outro',
}

export const itineraryStateLabels: Record<ItineraryState, string> = {
  idea: 'Ideia',
  pending: 'Pendente',
  booked: 'Reservado',
  completed: 'Concluído',
  cancelled: 'Cancelado',
}

export const expenseCategoryLabels: Record<ExpenseCategory, string> = {
  flights: 'Voos',
  transport: 'Transportes',
  accommodation: 'Alojamento',
  food: 'Alimentação',
  activities: 'Atividades',
  insurance: 'Seguro',
  shopping: 'Compras',
  other: 'Outros',
}

export const financialTypeLabels: Record<FinancialType, string> = {
  estimated: 'Estimado',
  actual: 'Real',
}

export const paymentStatusLabels: Record<PaymentStatus, string> = {
  unpaid: 'Por pagar',
  paid: 'Pago',
}

export const taskPriorityLabels: Record<TaskPriority, string> = {
  low: 'Baixa',
  medium: 'Média',
  high: 'Alta',
}

export const taskStateLabels: Record<TaskState, string> = {
  todo: 'A fazer',
  done: 'Feita',
  not_applicable: 'Não aplicável',
}
