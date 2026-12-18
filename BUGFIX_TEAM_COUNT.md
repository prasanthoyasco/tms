# ✅ Bug Fix: Team Members Count Display

## Issue
Project cards in the Projects Grid were showing "0 team members" even after adding team members to a project.

## Root Cause
The issue was in the **Backend**. The `team_members` field was missing from the **Zod Validation Schema** (`project.dto.js`).
When the frontend sent the project data (with team members), the backend's validation layer silently stripped out the `team_members` field because it wasn't defined in the schema. As a result, `null` was always saved to the database.

## Solution
1.  **Frontend**:
    - Added `parseTeamMembers` helper to safely parse `team_members` (handling both Arrays and JSON strings).
    - Updated `getProjectStats` to use this helper.
    - Updated `MultiSelect` components in Create/Edit modals to use this helper.
    - **Fixed Project Lead**: Corrected the binding in Edit Modal (was using `createForm` instead of `selectedProject`).
    - **Fixed Update Payload**: Added sanitization using `parseTeamMembers` before sending `team_members` in the update payload to prevent double-stringification errors.

```tsx
  // Safe parsing helper
  const parseTeamMembers = (val: any): string[] => { ... };

  // In Update Handler
  if (selectedProject.team_members) {
    const parsedMembers = parseTeamMembers(selectedProject.team_members);
    payload.append("team_members", JSON.stringify(parsedMembers));
  }
```

2.  **Backend**: Updated Zod schema to include `team_members` field validation (preventing it from being stripped).

## How to Verify
1.  Reload the page.
2.  The "40 team members" issue should be gone.
3.  Clicking "View Details" -> "Project Lead" should show the correct person.
4.  Updating the project (e.g. changing dates) should work without "Expected array" errors.

## Files Modified
- `frontend/src/components/Projects.tsx` (Fixed duplicate function, added helper)
- `backend/src/tms/project/dto/project.dto.js` (Added validation field)

## Status
✅ **Fixed**

