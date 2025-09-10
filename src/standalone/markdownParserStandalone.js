// Standalone JavaScript version of the Markdown Kanban Parser

class MarkdownKanbanParser {
    parseMarkdown(content) {
        const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
        const board = {
            valid: false,
            title: '',
            columns: [],
            yamlHeader: null,
            kanbanFooter: null
        };

        let currentColumn = null;
        let currentTask = null;
        let collectingDescription = false;
        let inYamlHeader = false;
        let inKanbanFooter = false;
        let yamlLines = [];
        let footerLines = [];
        let yamlStartFound = false;
        let columnIndex = 0;
        let taskIndexInColumn = 0;

        for (let i = 0; i < lines.length; i++) {
            const line = lines[i];
            const trimmedLine = line.trim();

            // Check for YAML header start (must be at the beginning)
            if (i === 0 && trimmedLine === '---') {
                inYamlHeader = true;
                yamlStartFound = true;
                yamlLines.push(line);
                continue;
            }

            // Collect YAML header lines
            if (inYamlHeader) {
                yamlLines.push(line);
                if (trimmedLine === '---' && i > 0) {
                    inYamlHeader = false;
                    board.yamlHeader = yamlLines.join('\n');
                }
                continue;
            }

            // Check for %%% separator (marks end of kanban content)
            if (trimmedLine === '%%%') {
                inKanbanFooter = true;
                footerLines.push(line);
                continue;
            }

            // Collect footer content
            if (inKanbanFooter) {
                footerLines.push(line);
                continue;
            }

            // Board title (H1)
            if (line.startsWith('# ')) {
                board.title = line.substring(2).trim();
                board.valid = true;
                continue;
            }

            // Column header (H2)
            if (line.startsWith('## ')) {
                // Save previous task if exists
                if (currentTask && currentColumn) {
                    currentColumn.tasks.push(currentTask);
                }

                const columnTitle = line.substring(3).trim();
                currentColumn = {
                    id: `col-${columnIndex++}`,
                    title: columnTitle,
                    tasks: []
                };
                board.columns.push(currentColumn);
                currentTask = null;
                collectingDescription = false;
                taskIndexInColumn = 0;
                continue;
            }

            // Task (list item)
            if (trimmedLine.startsWith('- ') && currentColumn) {
                // Save previous task if exists
                if (currentTask) {
                    currentColumn.tasks.push(currentTask);
                }

                const taskTitle = trimmedLine.substring(2).trim();
                currentTask = {
                    id: `task-${columnIndex - 1}-${taskIndexInColumn++}`,
                    title: taskTitle,
                    description: ''
                };
                collectingDescription = true;
                continue;
            }

            // Task description (indented lines after task)
            if (collectingDescription && currentTask && line.match(/^\s+/) && trimmedLine !== '') {
                if (currentTask.description) {
                    currentTask.description += '\n';
                }
                // Preserve indentation relative to task bullet
                const indent = line.search(/\S/);
                if (indent > 2) {
                    currentTask.description += line.substring(2);
                } else {
                    currentTask.description += trimmedLine;
                }
                continue;
            }

            // End description collection on non-indented, non-empty line
            if (collectingDescription && !line.match(/^\s+/) && trimmedLine !== '') {
                collectingDescription = false;
            }
        }

        // Save last task if exists
        if (currentTask && currentColumn) {
            currentColumn.tasks.push(currentTask);
        }

        // Set footer if collected
        if (footerLines.length > 0) {
            board.kanbanFooter = footerLines.join('\n');
        }

        return board;
    }

    boardToMarkdown(board) {
        let markdown = '';

        // Add YAML header if exists
        if (board.yamlHeader) {
            markdown += board.yamlHeader + '\n\n';
        }

        // Add board title
        if (board.title) {
            markdown += `# ${board.title}\n\n`;
        }

        // Add columns and tasks
        for (const column of board.columns) {
            markdown += `## ${column.title}\n\n`;
            
            for (const task of column.tasks) {
                markdown += `- ${task.title}\n`;
                
                if (task.description) {
                    const descriptionLines = task.description.split('\n');
                    for (const line of descriptionLines) {
                        if (line.trim()) {
                            markdown += `  ${line}\n`;
                        }
                    }
                }
            }
            
            markdown += '\n';
        }

        // Add footer if exists
        if (board.kanbanFooter) {
            markdown += board.kanbanFooter;
        }

        return markdown;
    }
}

module.exports = { MarkdownKanbanParser };