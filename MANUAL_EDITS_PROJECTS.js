/**
 * MANUAL EDITS NEEDED FOR PROJECTS.TSX
 * Copy and paste these changes to complete the team members feature
 */

// ============================================================
// EDIT 1: Add disabled prop to View Tasks button (Line ~503)
// ============================================================
// FIND THIS CODE:
/*
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={(e) => handleViewTasks(e, project)}
                  >
                    View Tasks
                  </Button>
*/

// REPLACE WITH:
/*
                  <Button
                    variant="ghost"
                    size="sm"
                    className="flex-1"
                    onClick={(e) => handleViewTasks(e, project)}
                    disabled={!canViewProjectTasks(project)}
                  >
                    View Tasks
                  </Button>
*/

// ============================================================
// EDIT 2: Add Team Members field to CREATE modal (After line ~592)
// ============================================================
// ADD THIS CODE after the "Project Lead" select field in the CREATE modal:
/*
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
                  <p className="text-xs text-gray-500 mt-1">Hold Ctrl/Cmd to select multiple team members</p>
                </div>
*/

// ============================================================
// EDIT 3: Add Team Members field to EDIT modal (Around line ~717)
// ============================================================
// ADD THIS CODE in the edit/view modal after the Project Lead field:
/*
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
                  disabled={!(currentUser.role === "Super Admin" || currentUser.role === "Admin" || currentUser.role === "Manager")}
                >
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name} {emp.department ? `(${emp.department})` : ""}
                    </option>
                  ))}
                </select>
                <p className="text-xs text-gray-500 mt-1">Hold Ctrl/Cmd to select multiple team members</p>
              </div>
*/

// ============================================================
// EDIT 4: Add team_members to update payload (Around line ~760)
// ============================================================
// FIND THIS CODE in the Save button onClick handler:
/*
                          if (selectedProject.project_lead) payload.append("project_lead", selectedProject.project_lead);

                          if (editFile) {
                            payload.append("document", editFile);
                          }
*/

// ADD THIS CODE between those two sections:
/*
                          if (selectedProject.team_members) {
                            payload.append("team_members", JSON.stringify(selectedProject.team_members));
                          }
*/
