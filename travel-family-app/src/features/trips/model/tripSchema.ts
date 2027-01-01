import { z } from 'zod/v3'

const dateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const timeSchema = z.string().regex(/^\d{2}:\d{2}$/)
const idSchema = z.string().min(1)

const tripSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1),
    startDate: dateSchema,
    endDate: dateSchema,
    travellers: z.number().int().nonnegative(),
    baseCurrency: z.enum(['EUR', 'VND', 'THB', 'KHR', 'USD', 'SGD']),
  })
  .passthrough()

const exchangeRateSchema = z
  .object({
    currency: z.enum(['EUR', 'VND', 'THB', 'KHR', 'USD', 'SGD']),
    perEur: z.number().positive(),
  })
  .passthrough()

const baseSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1),
    checkIn: dateSchema.nullable().optional(),
    checkOut: dateSchema.nullable().optional(),
    recommendedAreas: z.string().optional().default(''),
    avoidAreas: z.string().optional().default(''),
    tips: z.array(z.string()).default([]),
    warnings: z.array(z.string()).default([]),
    apps: z.array(z.string()).default([]),
    payment: z.string().optional().default(''),
  })
  .passthrough()

const daySchema = z
  .object({
    id: idSchema,
    date: dateSchema,
    number: z.number().int().positive(),
    baseId: idSchema.nullable(),
    summary: z.string().optional().default(''),
    notes: z.string().optional().default(''),
    status: z.string().optional().default('planned'),
  })
  .passthrough()

const placeSchema = z
  .object({
    id: idSchema,
    baseId: idSchema,
    name: z.string().min(1),
    category: z.string(),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
    address: z.string().optional().default(''),
    url: z.string().optional().default(''),
  })
  .passthrough()

const activitySchema = z
  .object({
    id: idSchema,
    dayId: idSchema,
    placeId: idSchema.nullable(),
    title: z.string().min(1),
    startTime: timeSchema.nullable().optional().default(null),
    endTime: timeSchema.nullable().optional().default(null),
    timeText: z.string().optional().default(''),
    durationHours: z.number().nonnegative(),
    category: z.string(),
    priority: z.enum(['mandatory', 'recommended', 'optional']),
    planningStatus: z.string().optional().default('planned'),
    executionStatus: z.enum(['todo', 'done', 'skipped']).default('todo'),
    rating: z.number().int().min(1).max(5).nullable().optional(),
    notes: z.string().optional().default(''),
    optionGroupId: idSchema.nullable(),
  })
  .passthrough()

const optionSchema = z
  .object({
    id: idSchema,
    name: z.string().min(1),
    priceMin: z.number().nullable(),
    priceMax: z.number().nullable(),
    priceUnit: z.enum(['night', 'total', 'person']).nullable().default(null),
    currency: z.enum(['EUR', 'VND', 'THB', 'KHR', 'USD', 'SGD']),
    rating: z.string().optional().default(''),
    pros: z.string().optional().default(''),
    alerts: z.string().optional().default(''),
    url: z.string().optional().default(''),
    bookingStatus: z.string().optional().default(''),
    freeCancellationUntil: dateSchema.nullable().optional(),
  })
  .passthrough()

const optionGroupSchema = z
  .object({
    id: idSchema,
    type: z.enum(['hotel', 'cruise', 'restaurant', 'poi', 'experience', 'transport']),
    baseId: idSchema,
    dayId: idSchema.nullable(),
    activeOptionId: idSchema.nullable(),
    options: z.array(optionSchema),
  })
  .passthrough()

const transferSchema = z
  .object({
    id: idSchema,
    dayId: idSchema,
    from: z.string().optional().default(''),
    to: z.string().optional().default(''),
    mode: z.enum(['car', 'transit', 'boat', 'flight', 'walk']),
    main: z.string().optional().default(''),
    alternative: z.string().optional().default(''),
    doorToDoor: z.string().optional().default(''),
    safetyMargin: z.string().optional().default(''),
    notes: z.string().optional().default(''),
  })
  .passthrough()

const walkingStopSchema = z
  .object({
    order: z.number().int().positive(),
    name: z.string().min(1),
    hiddenGem: z.boolean().default(false),
    lat: z.number().nullable(),
    lng: z.number().nullable(),
  })
  .passthrough()

const walkingRouteSchema = z
  .object({
    id: idSchema,
    baseId: idSchema,
    dayId: idSchema.nullable(),
    name: z.string().min(1),
    distanceKm: z.number().nonnegative(),
    duration: z.string().optional().default(''),
    difficulty: z.string().optional().default(''),
    stops: z.array(walkingStopSchema),
    tips: z.string().optional().default(''),
  })
  .passthrough()

const budgetLineSchema = z
  .object({
    id: idSchema,
    category: z.string(),
    economy: z.number().nonnegative(),
    realistic: z.number().nonnegative(),
    comfort: z.number().nonnegative(),
    notes: z.string().optional().default(''),
  })
  .passthrough()

const budgetSchema = z
  .object({
    contingencyPct: z
      .object({
        economy: z.number().nonnegative(),
        realistic: z.number().nonnegative(),
        comfort: z.number().nonnegative(),
      })
      .passthrough(),
    lines: z.array(budgetLineSchema),
  })
  .passthrough()

const expenseSchema = z
  .object({
    id: idSchema,
    date: dateSchema,
    category: z.string(),
    amount: z.number().nonnegative(),
    currency: z.enum(['EUR', 'VND', 'THB', 'KHR', 'USD', 'SGD']),
    perEurRate: z.number().positive(),
    amountEur: z.number().nonnegative().optional(),
    baseId: idSchema.nullable().optional(),
    dayId: idSchema.nullable().optional(),
    status: z.enum(['estimated', 'reserved', 'paid']).default('paid'),
    notes: z.string().optional().default(''),
  })
  .passthrough()

const checklistSchema = z
  .object({
    id: idSchema,
    task: z.string().min(1),
    period: z.string().optional().default(''),
    dueDate: dateSchema.nullable(),
    priority: z.string().optional().default('medium'),
    status: z.string().optional().default('todo'),
    notes: z.string().optional().default(''),
  })
  .passthrough()

export const tripFileSchemaV1 = z
  .object({
    schemaVersion: z.literal('1.0'),
    trip: tripSchema,
    exchangeRates: z.array(exchangeRateSchema).default([]),
    bases: z.array(baseSchema).default([]),
    days: z.array(daySchema).default([]),
    places: z.array(placeSchema).default([]),
    activities: z.array(activitySchema).default([]),
    optionGroups: z.array(optionGroupSchema).default([]),
    transfers: z.array(transferSchema).default([]),
    walkingRoutes: z.array(walkingRouteSchema).default([]),
    budget: budgetSchema,
    expenses: z.array(expenseSchema).default([]),
    checklist: z.array(checklistSchema).default([]),
  })
  .passthrough()

export type TripFileV1 = z.infer<typeof tripFileSchemaV1>
