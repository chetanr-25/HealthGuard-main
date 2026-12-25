import { createSmartRemindersHandlers } from '@/lib/server/smartRemindersHandler'

const handlers = createSmartRemindersHandlers()

export const GET = handlers.GET
export const POST = handlers.POST
export const PATCH = handlers.PATCH
