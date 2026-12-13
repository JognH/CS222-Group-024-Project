import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

const URL = "https://mdcgectdjkheaduakwft.supabase.co";
const KEY = "sb_publishable_UUZjXvblS3wof_a1pCsBNw_vBet1xtN";

export const supabase = createClient(URL, KEY);