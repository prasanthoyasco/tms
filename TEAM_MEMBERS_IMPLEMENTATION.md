# Team Members & Task Viewing Permissions - Implementation Summary

## ✅ Completed Backend Changes:

1. **Project Model** (`backend/src/tms/project/models/project.models.js`)
   - Added `team_members` field (JSON array of employee IDs)

2. **Frontend Project Interface** (`frontend/src/components/service/projectService.ts`)
   - Added `team_members?: string[]` to Project interface

3. **Frontend Projects Component** (`frontend/src/components/Projects.tsx`)
   - Added `team_members: [] as string[]` to create form state
   - Added team_members to FormData payload in handleCreateSubmit  
   - Added `canViewProjectTasks(project)` permission check function
   
## 🔨 Remaining Tasks:

### 1. Fix View Tasks Button Permission
**Location**: Lines 499-506 in Projects.tsx
**Change needed**: Add `disabled={!canViewProjectTasks(project)}` prop to Button

**Current code:**
```tsx
<Button
  variant="ghost"
  size="sm"
  className="flex-1"
  onClick={(e) => handleViewTasks(e, project)}
>
  View Tasks
</Button>
```

**Should be:**
```tsx
<Button
  variant="ghost"
  size="sm"
  className="flex-1"
  onClick={(e) => handleViewTasks(e, project)}
  disabled={!canViewProjectTasks(project)}
>
  View Tasks
</Button>
```

### 2. Add Team Members UI to Create Project Modal
**Location**: After the Project Lead select field (around line 592)
**Add multi-select for team members:**
```tsx
<div>
  <label className="block text-sm font-medium">Team Members</label>
  <select
   multiple
    value={createForm.team_members || []}
    onChange={(e) => {
      const selected = Array.from(e.target.selectedOptions, option => option.value);
      handleCreateChange("team_members", selected);
    }}
    className="mt-1 w-full rounded-md border p-2 min-h-[100px]"
  >
    {employees.map((emp) => (
      <option key={emp.id} value={emp.id}>
        {emp.name} {emp.department ? `(${emp.department})` : ""}
      </option>
    ))}
  </select>
  <p className="text-xs text-gray-500 mt-1">Hold Ctrl/Cmd to select multiple</p>
</div>
```

### 3. Add Team Members UI to Edit Project Modal
**Location**: In the view/edit modal (around line 717)
**Add similar multi-select for editing:**
```tsx
<div>
  <label className="block text-sm font-medium">Team Members</label>
  <select
    multiple
    value={selectedProject.team_members || []}
    onChange={(e) => {
      const selected = Array.from(e.target.selectedOptions, option => option.value);
      setSelectedProject((s) => s ? { ...s, team_members: selected } : s);
    }}
    className="mt-1 w-full rounded-md border p-2 min-h-[100px]"
  >
    {employees.map((emp) => (
      <option key={emp.id} value={emp.id}>
        {emp.name} {emp.department ? `(${emp.department})` : ""}
      </option>
    ))}
  </select>
  <p className="text-xs text-gray-500 mt-1">Hold Ctrl/Cmd to select multiple</p>
</div>
```

### 4. Update handleUpdateProject to include team_members
**Location**: Around line 760 in the Save button onClick
**Add team_members to payload:**
```tsx
if (selectedProject.team_members) {
  payload.append("team_members", JSON.stringify(selectedProject.team_members));
}
```

## Permission Logic:
The `canViewProjectTasks(project)` function checks:
- Super Admin: ✅ Can view all
- Admin: ✅ Can view all  
- Project Lead: ✅ Can view only their projects
- Others: ❌ Cannot view tasks

## Manual Steps Needed:
1. Add the `disabled` prop to View Tasks button (line ~503)
2. Add Team Members select field to Create Modal (after line ~592)
3. Add Team Members select field to Edit Modal (around line ~717)
4. Add team_members to update payload (around line  ~760)

