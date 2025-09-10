const fs = require('fs').promises;
const path = require('path');
const os = require('os');

class ConfigManager {
    constructor() {
        this.configDir = this.getConfigDirectory();
        this.configFile = path.join(this.configDir, 'config.json');
        
        // Default configuration
        this.defaultConfig = {
            enableBackups: true,
            backupInterval: 15,
            backupLocation: 'same-folder',
            maxBackupsPerFile: 10,
            openLinksInNewTab: false,
            whitespace: '4px',
            maxRowHeight: 0,
            showRowTags: false,
            theme: 'dark',
            columnWidth: 'medium',
            
            // Tag definitions
            tagStyles: {
                // Priority tags
                "high": {
                    "backgroundColor": "#ff6b6b",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#ff5252"
                },
                "medium": {
                    "backgroundColor": "#ffa726",
                    "foregroundColor": "#ffffff", 
                    "borderColor": "#ff9800"
                },
                "low": {
                    "backgroundColor": "#66bb6a",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#4caf50"
                },
                
                // Status tags
                "bug": {
                    "backgroundColor": "#e53e3e",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#c53030"
                },
                "feature": {
                    "backgroundColor": "#3182ce",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#2c5282"
                },
                "enhancement": {
                    "backgroundColor": "#805ad5",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#6b46c1"
                },
                "documentation": {
                    "backgroundColor": "#38b2ac",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#319795"
                },
                
                // Progress tags
                "todo": {
                    "backgroundColor": "#718096",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#4a5568"
                },
                "doing": {
                    "backgroundColor": "#ed8936",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#dd6b20"
                },
                "done": {
                    "backgroundColor": "#48bb78",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#38a169"
                },
                "blocked": {
                    "backgroundColor": "#f56565",
                    "foregroundColor": "#ffffff",
                    "borderColor": "#e53e3e"
                }
            },
            
            // Column colors (optional)
            columnStyles: {},
            
            // Custom CSS overrides
            customCSS: ""
        };
    }
    
    getConfigDirectory() {
        const platform = os.platform();
        const homeDir = os.homedir();
        
        switch (platform) {
            case 'win32':
                return path.join(homeDir, 'AppData', 'Local', 'MarkdownKanban');
            case 'darwin':
                return path.join(homeDir, 'Library', 'Application Support', 'MarkdownKanban');
            case 'linux':
                return path.join(homeDir, '.config', 'markdown-kanban');
            default:
                return path.join(homeDir, '.markdown-kanban');
        }
    }
    
    async ensureConfigDirectory() {
        try {
            await fs.mkdir(this.configDir, { recursive: true });
        } catch (error) {
            console.error('Failed to create config directory:', error);
        }
    }
    
    async loadConfig() {
        try {
            await this.ensureConfigDirectory();
            
            const configData = await fs.readFile(this.configFile, 'utf8');
            const config = JSON.parse(configData);
            
            // Merge with defaults to ensure all properties exist
            return { ...this.defaultConfig, ...config };
        } catch (error) {
            if (error.code === 'ENOENT') {
                // Config file doesn't exist, create it with defaults
                await this.saveConfig(this.defaultConfig);
                return this.defaultConfig;
            }
            
            console.error('Failed to load config:', error);
            return this.defaultConfig;
        }
    }
    
    async saveConfig(config) {
        try {
            await this.ensureConfigDirectory();
            
            const configData = JSON.stringify(config, null, 2);
            await fs.writeFile(this.configFile, configData, 'utf8');
            
            console.log('Configuration saved to:', this.configFile);
        } catch (error) {
            console.error('Failed to save config:', error);
        }
    }
    
    async updateConfig(updates) {
        try {
            const currentConfig = await this.loadConfig();
            const newConfig = { ...currentConfig, ...updates };
            await this.saveConfig(newConfig);
            return newConfig;
        } catch (error) {
            console.error('Failed to update config:', error);
            return null;
        }
    }
    
    getConfigPath() {
        return this.configFile;
    }
}

module.exports = ConfigManager;