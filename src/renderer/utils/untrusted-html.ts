import DOMPurify, { type Config } from "dompurify"

/**
 * DOMPurify options for HTML written by plugin authors (plugin README, config tips). On top of DOMPurify's defaults (no scripts or event handlers):
 * - no forms or form controls that could submit or navigate the window (`<input>` stays for GFM task list checkboxes, it cannot submit without a form);
 * - no `<style>`, `<link>`, `<meta>` or `<base>` that could restyle the app or change how links resolve;
 * - no `target`, `action` or `formaction` attributes.
 */
export const UntrustedHtmlSanitizeConfig = {
  FORBID_TAGS: ["form", "button", "textarea", "select", "option", "optgroup", "datalist", "style", "link", "meta", "base"],
  FORBID_ATTR: ["target", "action", "formaction", "form"],
} satisfies Config

export function sanitizeUntrustedHtml(html: string) {
  return DOMPurify.sanitize(html, UntrustedHtmlSanitizeConfig)
}
