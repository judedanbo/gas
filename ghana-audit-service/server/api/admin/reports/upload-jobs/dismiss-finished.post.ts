// Former address of this endpoint, kept for admin pages that were opened
// before upload jobs moved to /api/admin/upload-jobs (they keep polling here
// until reloaded). Safe to delete once no such page can still be open.
export { default } from '../../upload-jobs/dismiss-finished.post'
