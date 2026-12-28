const KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
export const H = { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' };
export async function allowedCaller(req: Request, rest: (p: string) => Promise<any>) {
  const cfg = await rest(`checker_config?key=eq.run_key&select=value`);
  return !!cfg?.[0] && req.headers.get('x-run-key') === cfg[0].value;
}
