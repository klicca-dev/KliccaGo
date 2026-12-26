import { createClient } from '@supabase/supabase-js';

const supabaseUrl = 'https://oueuegtxusbnxibfhdec.supabase.co';
const supabaseAnonKey = 'sb_publishable_K7u2jvlLkMSOJfl0AjjVIg_JARnyaU3';

export const supabase = createClient(supabaseUrl, supabaseAnonKey);