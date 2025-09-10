// Standalone JavaScript version of Board Operations

class BoardOperations {
    moveTask(board, taskId, targetColumnId, targetIndex) {
        // Find the task and its current column
        let task = null;
        let sourceColumn = null;
        let sourceIndex = -1;

        for (const column of board.columns) {
            const index = column.tasks.findIndex(t => t.id === taskId);
            if (index !== -1) {
                task = column.tasks[index];
                sourceColumn = column;
                sourceIndex = index;
                break;
            }
        }

        if (!task || !sourceColumn) {
            throw new Error('Task not found');
        }

        // Find target column
        const targetColumn = board.columns.find(c => c.id === targetColumnId);
        if (!targetColumn) {
            throw new Error('Target column not found');
        }

        // Remove task from source column
        sourceColumn.tasks.splice(sourceIndex, 1);

        // Add task to target column at specified index
        const insertIndex = Math.min(targetIndex, targetColumn.tasks.length);
        targetColumn.tasks.splice(insertIndex, 0, task);

        return board;
    }

    addTask(board, columnId, task) {
        const column = board.columns.find(c => c.id === columnId);
        if (!column) {
            throw new Error('Column not found');
        }

        // Generate task ID if not provided
        if (!task.id) {
            task.id = `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        }

        column.tasks.push(task);
        return board;
    }

    updateTask(board, taskId, updates) {
        for (const column of board.columns) {
            const task = column.tasks.find(t => t.id === taskId);
            if (task) {
                Object.assign(task, updates);
                return board;
            }
        }
        throw new Error('Task not found');
    }

    deleteTask(board, taskId) {
        for (const column of board.columns) {
            const index = column.tasks.findIndex(t => t.id === taskId);
            if (index !== -1) {
                column.tasks.splice(index, 1);
                return board;
            }
        }
        throw new Error('Task not found');
    }

    addColumn(board, column) {
        // Generate column ID if not provided
        if (!column.id) {
            column.id = `col-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
        }

        if (!column.tasks) {
            column.tasks = [];
        }

        board.columns.push(column);
        return board;
    }

    updateColumn(board, columnId, updates) {
        const column = board.columns.find(c => c.id === columnId);
        if (!column) {
            throw new Error('Column not found');
        }

        Object.assign(column, updates);
        return board;
    }

    deleteColumn(board, columnId) {
        const index = board.columns.findIndex(c => c.id === columnId);
        if (index === -1) {
            throw new Error('Column not found');
        }

        board.columns.splice(index, 1);
        return board;
    }

    moveColumn(board, columnId, targetIndex) {
        const sourceIndex = board.columns.findIndex(c => c.id === columnId);
        if (sourceIndex === -1) {
            throw new Error('Column not found');
        }

        const column = board.columns[sourceIndex];
        board.columns.splice(sourceIndex, 1);
        
        const insertIndex = Math.min(targetIndex, board.columns.length);
        board.columns.splice(insertIndex, 0, column);

        return board;
    }

    duplicateTask(board, taskId) {
        for (const column of board.columns) {
            const taskIndex = column.tasks.findIndex(t => t.id === taskId);
            if (taskIndex !== -1) {
                const originalTask = column.tasks[taskIndex];
                const newTask = {
                    ...originalTask,
                    id: `task-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`,
                    title: `${originalTask.title} (copy)`
                };
                
                column.tasks.splice(taskIndex + 1, 0, newTask);
                return board;
            }
        }
        throw new Error('Task not found');
    }

    sortTasks(board, columnId, sortBy = 'title') {
        const column = board.columns.find(c => c.id === columnId);
        if (!column) {
            throw new Error('Column not found');
        }

        column.tasks.sort((a, b) => {
            if (sortBy === 'title') {
                return a.title.localeCompare(b.title);
            }
            // Add more sort options as needed
            return 0;
        });

        return board;
    }

    searchTasks(board, query) {
        const results = [];
        const lowerQuery = query.toLowerCase();

        for (const column of board.columns) {
            for (const task of column.tasks) {
                if (task.title.toLowerCase().includes(lowerQuery) ||
                    (task.description && task.description.toLowerCase().includes(lowerQuery))) {
                    results.push({
                        task: task,
                        column: column
                    });
                }
            }
        }

        return results;
    }
}

module.exports = { BoardOperations };