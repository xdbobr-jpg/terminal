class WebTerminal {
    constructor() {
        this.output = document.getElementById('output');
        this.input = document.getElementById('input');
        this.prompt = document.getElementById('prompt');
        this.inputLine = document.getElementById('input-line');
        
        this.sessionId = null;
        this.username = null;
        this.commandHistory = [];
        this.historyIndex = -1;
        this.isLoggedIn = false;
        this.isExecutingScript = false;
        
        this.init();
    }
    
    init() {
        this.input.addEventListener('keydown', (e) => this.handleKeyDown(e));
        document.addEventListener('click', () => this.input.focus());
        
        this.showWelcome();
        this.showLoginPrompt();
    }
    
    showWelcome() {
        const banner = `
╔═══════════════════════════════════════════════════════════════╗
║                                                               ║
║   ██╗    ██╗███████╗██████╗ ████████╗███████╗██████╗ ███╗   ███╗║
║   ██║    ██║██╔════╝██╔══██╗╚══██╔══╝██╔════╝██╔══██╗████╗ ████║║
║   ██║ █╗ ██║█████╗  ██████╔╝   ██║   █████╗  ██████╔╝██╔████╔██║║
║   ██║███╗██║██╔══╝  ██╔══██╗   ██║   ██╔══╝  ██╔══██╗██║╚██╔╝██║║
║   ╚███╔███╔╝███████╗██████╔╝   ██║   ███████╗██║  ██║██║ ╚═╝ ██║║
║    ╚══╝╚══╝ ╚══════╝╚═════╝    ╚═╝   ╚══════╝╚═╝  ╚═╝╚═╝     ╚═╝║
║                                                               ║
║              Web-based Terminal with 100+ Commands            ║
║                                                               ║
╚═══════════════════════════════════════════════════════════════╝
`;
        this.printLine(banner, 'welcome-banner');
    }
    
    showLoginPrompt() {
        this.printLine('Please enter your username to continue:', 'login-prompt');
        this.printLine('(Username must be 2-20 characters, letters, numbers, _ and - only)', 'system');
        this.prompt.textContent = 'login: ';
    }
    
    async handleKeyDown(e) {
        if (e.key === 'Enter') {
            const value = this.input.value.trim();
            this.input.value = '';
            
            if (!this.isLoggedIn) {
                await this.handleLogin(value);
            } else {
                await this.executeCommand(value);
            }
        } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            this.navigateHistory(-1);
        } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            this.navigateHistory(1);
        } else if (e.key === 'Tab') {
            e.preventDefault();
            this.autoComplete();
        } else if (e.ctrlKey && e.key === 'c') {
            this.printLine('^C', 'system');
            this.input.value = '';
            this.isExecutingScript = false;
        } else if (e.ctrlKey && e.key === 'l') {
            e.preventDefault();
            this.clearScreen();
        }
    }
    
    async handleLogin(username) {
        if (!username) {
            this.printLine('Username cannot be empty', 'error');
            return;
        }
        
        this.printLine(`login: ${username}`, 'command-line');
        
        try {
            const response = await fetch('/api/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.sessionId = data.sessionId;
                this.username = data.username;
                this.isLoggedIn = true;
                
                this.printLine(`\nWelcome, ${this.username}!`, 'success');
                this.printLine('Type "help" to see available commands.\n', 'info');
                this.updatePrompt();
            } else {
                this.printLine(`Error: ${data.error}`, 'error');
            }
        } catch (error) {
            this.printLine(`Connection error: ${error.message}`, 'error');
        }
    }
    
    updatePrompt() {
        this.prompt.textContent = `${this.username}@webterminal:~$ `;
    }
    
    async executeCommand(commandLine) {
        if (!commandLine) {
            this.printLine(`${this.prompt.textContent}`, 'prompt-line');
            return;
        }
        
        // Add to history
        this.commandHistory.push(commandLine);
        this.historyIndex = this.commandHistory.length;
        
        // Print the command
        this.printLine(`${this.prompt.textContent}${commandLine}`, 'prompt-line');
        
        try {
            const response = await fetch('/api/execute', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ 
                    command: commandLine, 
                    sessionId: this.sessionId 
                })
            });
            
            const data = await response.json();
            
            if (data.output) {
                await this.handleOutput(data.output);
            }
        } catch (error) {
            this.printLine(`Connection error: ${error.message}`, 'error');
        }
        
        this.scrollToBottom();
    }
    
    async handleOutput(output) {
        // Handle special outputs
        if (output === '__CLEAR__') {
            this.clearScreen();
            return;
        }
        
        if (output === '__LOGOUT__') {
            this.logout();
            return;
        }
        
        if (output.startsWith('__ASCII_ART__')) {
            const params = JSON.parse(output.substring(13));
            await this.generateAsciiArt(params.url, params.width);
            return;
        }
        
        if (output.startsWith('__SCRIPT__')) {
            const url = output.substring(10);
            await this.executeScript(url);
            return;
        }
        
        if (output.startsWith('__WAIT__')) {
            const ms = parseInt(output.substring(8));
            await this.wait(ms);
            return;
        }
        
        if (output.startsWith('__FETCH__')) {
            const url = output.substring(9);
            await this.fetchUrl(url);
            return;
        }
        
        // Regular output
        this.printLine(output);
    }
    
    async generateAsciiArt(url, width) {
        this.printLine('Generating ASCII art...', 'info');
        
        try {
            const response = await fetch('/api/ascii-art', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url, width })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.printLine(data.ascii, 'ascii-art');
            } else {
                this.printLine(`Error: ${data.error}`, 'error');
            }
        } catch (error) {
            this.printLine(`Error generating ASCII art: ${error.message}`, 'error');
        }
    }
    
    async executeScript(url) {
        this.printLine(`Fetching script from: ${url}`, 'info');
        this.isExecutingScript = true;
        
        try {
            const response = await fetch('/api/fetch-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });
            
            const data = await response.json();
            
            if (!data.success) {
                this.printLine(`Error: ${data.error}`, 'error');
                this.isExecutingScript = false;
                return;
            }
            
            const lines = data.content.split('\n');
            this.printLine(`Executing script (${lines.length} lines)...`, 'info');
            
            for (let i = 0; i < lines.length; i++) {
                if (!this.isExecutingScript) {
                    this.printLine('Script execution cancelled.', 'warning');
                    break;
                }
                
                const line = lines[i].trim();
                
                // Skip empty lines and comments
                if (!line || line.startsWith('#') || line.startsWith('//')) {
                    continue;
                }
                
                // Check for wait command
                const waitMatch = line.match(/^wait\s+(\d+)\s+(ms|sec|min|hour)$/i);
                if (waitMatch) {
                    const value = parseInt(waitMatch[1]);
                    const unit = waitMatch[2].toLowerCase();
                    const multipliers = { ms: 1, sec: 1000, min: 60000, hour: 3600000 };
                    const ms = value * multipliers[unit];
                    
                    this.printLine(`[Script] Waiting ${value} ${unit}...`, 'system');
                    await this.wait(ms);
                    continue;
                }
                
                // Execute command
                this.printLine(`[Script:${i + 1}] ${line}`, 'system');
                
                try {
                    const cmdResponse = await fetch('/api/execute', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ 
                            command: line, 
                            sessionId: this.sessionId 
                        })
                    });
                    
                    const cmdData = await cmdResponse.json();
                    
                    if (cmdData.output && cmdData.output !== '__CLEAR__') {
                        // Don't process special commands in scripts
                        if (!cmdData.output.startsWith('__')) {
                            this.printLine(cmdData.output);
                        }
                    }
                    
                    if (cmdData.error) {
                        this.printLine(`Error at line ${i + 1}: ${cmdData.output}`, 'error');
                        this.printLine(`Command was: "${line}"`, 'error');
                    }
                } catch (error) {
                    this.printLine(`Error executing line ${i + 1}: ${error.message}`, 'error');
                }
                
                this.scrollToBottom();
            }
            
            this.printLine('Script execution completed.', 'success');
        } catch (error) {
            this.printLine(`Error fetching script: ${error.message}`, 'error');
        }
        
        this.isExecutingScript = false;
    }
    
    async fetchUrl(url) {
        this.printLine(`Fetching: ${url}`, 'info');
        
        try {
            const response = await fetch('/api/fetch-script', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ url })
            });
            
            const data = await response.json();
            
            if (data.success) {
                this.printLine(data.content);
            } else {
                this.printLine(`Error: ${data.error}`, 'error');
            }
        } catch (error) {
            this.printLine(`Error: ${error.message}`, 'error');
        }
    }
    
    wait(ms) {
        return new Promise(resolve => setTimeout(resolve, ms));
    }
    
    clearScreen() {
        this.output.innerHTML = '';
    }
    
    logout() {
        this.sessionId = null;
        this.username = null;
        this.isLoggedIn = false;
        this.commandHistory = [];
        this.historyIndex = -1;
        
        this.clearScreen();
        this.showWelcome();
        this.showLoginPrompt();
    }
    
    printLine(text, className = '') {
        const line = document.createElement('div');
        line.className = `line ${className}`;
        line.textContent = text;
        this.output.appendChild(line);
        this.scrollToBottom();
    }
    
    scrollToBottom() {
        const terminal = document.getElementById('terminal');
        terminal.scrollTop = terminal.scrollHeight;
    }
    
    navigateHistory(direction) {
        if (this.commandHistory.length === 0) return;
        
        this.historyIndex += direction;
        
        if (this.historyIndex < 0) {
            this.historyIndex = 0;
        } else if (this.historyIndex >= this.commandHistory.length) {
            this.historyIndex = this.commandHistory.length;
            this.input.value = '';
            return;
        }
        
        this.input.value = this.commandHistory[this.historyIndex];
    }
    
    autoComplete() {
        const value = this.input.value.toLowerCase();
        if (!value) return;
        
        const commands = [
            'help', 'man', 'version', 'about', 'whoami', 'hostname', 'date', 'time',
            'uptime', 'clear', 'calc', 'add', 'sub', 'mul', 'div', 'mod', 'pow',
            'sqrt', 'abs', 'round', 'floor', 'ceil', 'sin', 'cos', 'tan', 'log',
            'log10', 'exp', 'pi', 'e', 'random', 'uuid', 'password', 'dice', 'coin',
            'shuffle', 'pick', 'range', 'seq', 'fibonacci', 'prime', 'isprime',
            'factorial', 'gcd', 'lcm', 'echo', 'upper', 'lower', 'capitalize',
            'title', 'reverse', 'length', 'wordcount', 'charcount', 'repeat',
            'replace', 'trim', 'split', 'join', 'substr', 'indexof', 'contains',
            'startswith', 'endswith', 'padleft', 'padright', 'base64encode',
            'base64decode', 'urlencode', 'urldecode', 'hex', 'unhex', 'binary',
            'unbinary', 'rot13', 'morse', 'unmorse', 'ascii', 'fromascii', 'hash',
            'now', 'timestamp', 'fromtimestamp', 'dateformat', 'dayofweek', 'month',
            'year', 'calendar', 'countdown', 'timezone', 'set', 'get', 'unset',
            'vars', 'export', 'import', 'history', 'clearhistory', 'session',
            'logout', 'art', 'box', 'banner', 'line', 'tree', 'heart', 'star',
            'smiley', 'table', 'progress', 'rps', 'guess', 'hangman', 'trivia',
            'answer', 'fortune', 'joke', 'quote', 'magic8ball', 'slots', 'color',
            'ip', 'useragent', 'lorem', 'countdown2', 'stopwatch', 'timer',
            'convert', 'calc2', 'sort', 'curl', 'ping', 'wget', 'headers', 'dns',
            'whois', 'status', 'encode', 'decode', 'json', 'env', 'memory', 'cpu',
            'platform', 'arch', 'nodeversion', 'pid', 'cwd', 'pwd', 'ls', 'srt',
            'wait', 'run', 'alias', 'unalias', 'cowsay', 'figlet', 'matrix',
            'rain', 'fire', 'wave', 'sparkle', 'emoji', 'weather', 'horoscope',
            'credits', 'license', 'source', 'feedback', 'exit'
        ];
        
        const matches = commands.filter(cmd => cmd.startsWith(value));
        
        if (matches.length === 1) {
            this.input.value = matches[0];
        } else if (matches.length > 1) {
            this.printLine(`${this.prompt.textContent}${value}`, 'prompt-line');
            this.printLine(matches.join('  '), 'info');
        }
    }
}

// Initialize terminal when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    window.terminal = new WebTerminal();
});