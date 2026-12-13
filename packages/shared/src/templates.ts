export const TEMPLATE_VARIABLES = ['guest_name', 'bride_name', 'groom_name', 'wedding_date', 'venue_name', 'personal_rsvp_link', 'reception_time', 'chuppah_time'] as const;
export type TemplateVariable = (typeof TEMPLATE_VARIABLES)[number];

export function extractVariables(template: string): string[] {
  return [...new Set([...template.matchAll(/\{([a-z_]+)\}/g)].map((m) => m[1]!))];
}

export function validateTemplate(template: string): { ok: boolean; unknown: string[]; hasLink: boolean } {
  const vars = extractVariables(template);
  const unknown = vars.filter((v) => !(TEMPLATE_VARIABLES as readonly string[]).includes(v));
  return { ok: unknown.length === 0, unknown, hasLink: vars.includes('personal_rsvp_link') };
}

export function renderTemplate(template: string, values: Partial<Record<TemplateVariable, string>>): string {
  const v = validateTemplate(template);
  if (!v.ok) throw new Error(`Unknown template variables: ${v.unknown.join(', ')}`);
  return template.replace(/\{([a-z_]+)\}/g, (_, k: TemplateVariable) => {
    const val = values[k];
    if (val === undefined || val === '') throw new Error(`Missing value for {${k}}`);
    return val;
  });
}

export const DEFAULT_INVITE_TEMPLATE = `היי {guest_name} ❤️

אנחנו מתרגשים להזמין אותך לחתונה שלנו!

{bride_name} & {groom_name}

📅 {wedding_date}
📍 {venue_name}

נשמח לדעת אם תגיעו לחגוג איתנו.

לאישור הגעה:
{personal_rsvp_link}

מחכים לראותכם!`;

export const DEFAULT_REMINDER_TEMPLATE = `היי {guest_name} 😊

רק רצינו להזכיר שהחתונה שלנו מתקרבת.

נשמח לדעת אם תוכלו להגיע ולחגוג איתנו.

לאישור הגעה:
{personal_rsvp_link}

תודה ❤️`;
