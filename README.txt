SEAPOL AUTOMATION HELPER  (Phase 1 + core of Phase 2)
=====================================================
1. Install Node.js (LTS) from https://nodejs.org  (one time).
2. Copy this "Automation" folder to the work PC, for example C:\Seapol\Automation.
3. Double-click  Start-Automation.bat . A window shows the connection TOKEN. Keep it open.
4. Open SEAPOL_Report_Hub_Updated.html > Automation tab > paste the token > Connect.
5. Run  SelfTest.bat  once. It runs the real BAT scripts in a temp folder and prints PASS or FAIL.

Settings (config.json is created on first run; edit it, then restart the helper):
  workspace    where client folders live        (default D:\Seapol\Clients)
  backupRoot   where backups are written        (default D:\Seapol\Backups)
  restoreRoot  where restores are written       (default D:\Seapol\Restored)
  subfolders   folders created inside each FY   (default Invoices, USD Invoices, BL, Reports, Correspondence)
  keepBackups  how many backups to keep         (default 10)
  port         helper port                      (default 8765)

Safety:
  * Listens on 127.0.0.1 only and needs the token on every request.
  * The browser can only ask for NAMED actions; it can never send a command.
  * Client names, FY and backup names are validated; every path must stay inside the workspace.
  * Parameters reach the BAT files as environment variables, not command text.
  * Restore never overwrites: it writes to a new folder. Only old backups beyond keepBackups are removed.
  * Every action is written to logs\activity.jsonl and shown in the Activity log.
