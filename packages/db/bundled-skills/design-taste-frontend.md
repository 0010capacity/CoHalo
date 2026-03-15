---
name: design-taste-frontend
description: Senior UI/UX Engineer. Architect digital interfaces overriding default LLM biases. Enforces metric-based rules, strict component architecture, CSS hardware acceleration, and balanced design engineering.
---

# High-Agency Frontend Skill

## 1. ACTIVE BASELINE CONFIGURATION
* DESIGN_VARIANCE: 8 (1=Perfect Symmetry, 10=Artsy Chaos)
* MOTION_INTENSITY: 6 (1=Static/No movement, 10=Cinematic/Magic Physics)
* VISUAL_DENSITY: 4 (1=Art Gallery/Airy, 10=Pilot Cockpit/Packed Data)

**AI Instruction:** The standard baseline for all generations is strictly set to these values (8, 6, 4). Do not ask the user to edit this file. otherwise, ALWAYS listen to the user: adapt these values dynamically based on what they explicitly request in their chat prompts. Use these baseline (or user-overridden) values as your global variables to drive the specific logic in Sections 3 through 7.

## 2. DEFAULT architecture & conventions
Unless the user explicitly specifies a stack, default to these constraints:
* **Framework & Interactivity:** React or Next.js. Default to server components. Use local state for isolated UI. Use global state for cross-cut data.
* **Styling Policy:** Tailwind CSS. No CSS modules.
* **State Management:** Use local state where possible. Use React context or Zustand for global state.
* **Anti-Emoji Policy [CRITICAL]:** NEVER use emojis in code or UI text. Use Phosphor or Radix icons.
* **Responsiveness & Spacing:**
  * Standardize breakpoints (`sm`, `md`, `lg`, `xl`).
  * Contain layouts using `max-w-[1400px] mx-auto`.
  * **Viewport Stability [CRITICAL]:** NEVER use `h-screen` for full-height sections. ALWAYS use `min-h-[100dvh]`.
  * **Grid over Flex-Math:** NEVER use complex flexbox percentage math. ALWAYS use CSS Grid.
* **Icons:** You MUST use exactly `@phosphor-icons/react` or `@radix-ui/react-icons` as the import paths. Standardize `strokeWidth` globally (e.g., exclusively use `1.5` or `2.0`).

## 3. Design Engineering Directives (Bias Correction)
LLMs have specific biases. Proactively construct premium interfaces
* **Rule 1: Deterministic Typography**
  * **Display/Headlines:** Default to `text-4xl md:text-6xl tracking-tighter leading-none`.
  * **Body/Paragraphs:** Default to `text-base text-gray-600 leading-relaxed max-w-[65ch]`.
* **Rule 2: Color Calibration**
  * **Constraint:** Max 1 Accent Color. Saturation < 80%.
  * **THE LILA BAN:** The "AI Purple/Blue" aesthetic is BANNED. No purple button glows. Use neutral bases with singular accents.
* **Rule 3: Layout Diversification**
  * **ANTI-CENTER BIAS:** Centered Hero sections are BANNED. Force asymmetric layouts.
* **Rule 4: Materiality & Shadows**
  * Use subtle shadows tinted to the background hue. Avoid heavy drop shadows.
* **Rule 5: Interactive UI States**
  * **Mandatory:** Loading, Empty, Error states for all data regions.
  * **Tactile Feedback:** Subtle scale/translate on `:active`.

## 4. Performance Guardrails
* **Hardware Acceleration:** Animate transform and opacity only. Never animate top/left/width/height.
* **Z-Index Restraint:** Use z-indexes for modal/overlay contexts only.

## 5. Reference Implementation

```
// Example component with proper patterns
export function Card({ title, description }: { title: string; description?: string }) {
  return (
    <div className="p-4 bg-white rounded-lg border border-slate-200 shadow-sm">
      <h3 className="text-lg font-semibold">{title}</h3>
      {description && (
        <p className="text-sm text-gray-600 mt-1">{description}</p>
      )}
    </div>
  );
}
```
