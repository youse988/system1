import { createClient } from '@supabase/supabase-js'

const supabaseUrl = 'https://lamuwgfsqqjgdcvepgee.supabase.co'
const supabaseKey = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImxhbXV3Z2ZzcXFqZ2RjdmVwZ2VlIiwicm9sZSI6ImFub24iLCJpYXQiOjE3Nzg2MTI3NzcsImV4cCI6MjA5NDE4ODc3N30.bn9odonfGauVasCT1uM96Wv-VITBSAfypCR4dspbi_Q'

const supabase = createClient(
  supabaseUrl,
  supabaseKey
)

export default supabase
