const express = require('express');
const path = require('path');
const axios = require('axios');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// Store users in memory (for demo purposes)
const users = new Map();
const sessions = new Map();

// API endpoint for executing commands
app.post('/api/execute', async (req, res) => {
    const { command, sessionId } = req.body;
    
    try {
        const result = await executeCommand(command, sessionId);
        res.json(result);
    } catch (error) {
        res.json({ 
            success: false, 
            output: `Error: ${error.message}`,
            error: true 
        });
    }
});

// API endpoint for fetching scripts
app.post('/api/fetch-script', async (req, res) => {
    const { url } = req.body;
    
    try {
        const response = await axios.get(url, { timeout: 10000 });
        res.json({ success: true, content: response.data });
    } catch (error) {
        res.json({ success: false, error: `Failed to fetch script: ${error.message}` });
    }
});

// API endpoint for ASCII art generation
app.post('/api/ascii-art', async (req, res) => {
    const { url, width = 80 } = req.body;
    
    try {
        const Jimp = require('jimp');
        const response = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 });
        const image = await Jimp.read(Buffer.from(response.data));
        
        const aspectRatio = image.getHeight() / image.getWidth();
        const height = Math.floor(width * aspectRatio * 0.5);
        
        image.resize(width, height);
        image.grayscale();
        
        const chars = ' .:-=+*#%@';
        let ascii = '';
        
        for (let y = 0; y < height; y++) {
            for (let x = 0; x < width; x++) {
                const pixel = Jimp.intToRGBA(image.getPixelColor(x, y));
                const brightness = (pixel.r + pixel.g + pixel.b) / 3;
                const charIndex = Math.floor((brightness / 255) * (chars.length - 1));
                ascii += chars[charIndex];
            }
            ascii += '\n';
        }
        
        res.json({ success: true, ascii });
    } catch (error) {
        res.json({ success: false, error: `Failed to generate ASCII art: ${error.message}` });
    }
});

// Login/Register endpoint
app.post('/api/login', (req, res) => {
    const { username } = req.body;
    
    if (!username || username.length < 2 || username.length > 20) {
        return res.json({ success: false, error: 'Username must be 2-20 characters' });
    }
    
    if (!/^[a-zA-Z0-9_-]+$/.test(username)) {
        return res.json({ success: false, error: 'Username can only contain letters, numbers, _ and -' });
    }
    
    const sessionId = Math.random().toString(36).substring(2, 15);
    
    if (!users.has(username)) {
        users.set(username, { 
            created: new Date(),
            variables: {},
            history: []
        });
    }
    
    sessions.set(sessionId, {
        username,
        variables: {},
        cwd: '~'
    });
    
    res.json({ success: true, sessionId, username });
});

// Command execution logic
async function executeCommand(commandLine, sessionId) {
    const session = sessions.get(sessionId);
    if (!session) {
        return { success: false, output: 'Session expired. Please refresh the page.', error: true };
    }
    
    const username = session.username;
    const trimmed = commandLine.trim();
    
    if (!trimmed) {
        return { success: true, output: '' };
    }
    
    // Parse command and arguments
    const parts = parseCommand(trimmed);
    const cmd = parts[0].toLowerCase();
    const args = parts.slice(1);
    
    // Get command handler
    const handler = commands[cmd];
    
    if (!handler) {
        return { 
            success: false, 
            output: `Command not found: '${cmd}'. Type 'help' for available commands.`,
            error: true 
        };
    }
    
    try {
        const result = await handler(args, session, username);
        return { success: true, output: result };
    } catch (error) {
        return { 
            success: false, 
            output: `Error in command '${cmd}': ${error.message}`,
            error: true 
        };
    }
}

// Parse command line into parts (handles quotes)
function parseCommand(line) {
    const parts = [];
    let current = '';
    let inQuotes = false;
    let quoteChar = '';
    
    for (let i = 0; i < line.length; i++) {
        const char = line[i];
        
        if ((char === '"' || char === "'") && !inQuotes) {
            inQuotes = true;
            quoteChar = char;
        } else if (char === quoteChar && inQuotes) {
            inQuotes = false;
            quoteChar = '';
        } else if (char === ' ' && !inQuotes) {
            if (current) {
                parts.push(current);
                current = '';
            }
        } else {
            current += char;
        }
    }
    
    if (current) {
        parts.push(current);
    }
    
    return parts;
}

// All 100+ commands
const commands = {
    // === HELP & INFO (1-10) ===
    help: (args, session) => {
        const page = parseInt(args[0]) || 1;
        const perPage = 10;
        const cmdList = Object.keys(commands).sort();
        const totalPages = Math.ceil(cmdList.length / perPage);
        
        if (page < 1 || page > totalPages) {
            return `Invalid page. Available pages: 1-${totalPages}`;
        }
        
        const start = (page - 1) * perPage;
        const end = start + perPage;
        const pageCommands = cmdList.slice(start, end);
        
        let output = `=== HELP - Page ${page}/${totalPages} ===\n\n`;
        
        pageCommands.forEach((cmd, i) => {
            const desc = commandDescriptions[cmd] || 'No description';
            output += `${start + i + 1}. ${cmd} - ${desc}\n`;
        });
        
        output += `\nType 'help <page>' to see more commands (e.g., 'help 2')`;
        output += `\nType 'man <command>' for detailed usage`;
        
        return output;
    },
    
    man: (args) => {
        const cmd = args[0];
        if (!cmd) return 'Usage: man <command>';
        
        const manual = commandManuals[cmd];
        if (!manual) return `No manual entry for '${cmd}'`;
        
        return manual;
    },
    
    version: () => 'WebTerminal v1.0.0 - Built with Node.js & Express',
    
    about: () => `
╔══════════════════════════════════════════╗
║         WebTerminal v1.0.0               ║
║  A web-based terminal with 100+ commands ║
║                                          ║
║  Features:                               ║
║  • ASCII art generation from images      ║
║  • Script execution from URLs            ║
║  • Math & text operations                ║
║  • Games & utilities                     ║
║                                          ║
║  Type 'help' to get started!             ║
╚══════════════════════════════════════════╝`,
    
    whoami: (args, session, username) => username,
    
    hostname: () => 'webterminal.render.com',
    
    date: () => new Date().toString(),
    
    time: () => new Date().toLocaleTimeString(),
    
    uptime: () => {
        const uptime = process.uptime();
        const hours = Math.floor(uptime / 3600);
        const minutes = Math.floor((uptime % 3600) / 60);
        const seconds = Math.floor(uptime % 60);
        return `Uptime: ${hours}h ${minutes}m ${seconds}s`;
    },
    
    clear: () => '__CLEAR__',
    
    // === MATH COMMANDS (11-30) ===
    calc: (args) => {
        if (args.length === 0) return 'Usage: calc <expression>';
        const expr = args.join(' ');
        try {
            // Safe math evaluation
            const result = Function('"use strict"; return (' + expr.replace(/[^0-9+\-*/().%\s]/g, '') + ')')();
            return `${expr} = ${result}`;
        } catch (e) {
            return `Invalid expression: ${expr}`;
        }
    },
    
    add: (args) => {
        if (args.length < 2) return 'Usage: add <num1> <num2> [num3...]';
        const nums = args.map(Number);
        if (nums.some(isNaN)) return 'Error: All arguments must be numbers';
        return nums.reduce((a, b) => a + b, 0).toString();
    },
    
    sub: (args) => {
        if (args.length < 2) return 'Usage: sub <num1> <num2>';
        const [a, b] = args.map(Number);
        if (isNaN(a) || isNaN(b)) return 'Error: Arguments must be numbers';
        return (a - b).toString();
    },
    
    mul: (args) => {
        if (args.length < 2) return 'Usage: mul <num1> <num2> [num3...]';
        const nums = args.map(Number);
        if (nums.some(isNaN)) return 'Error: All arguments must be numbers';
        return nums.reduce((a, b) => a * b, 1).toString();
    },
    
    div: (args) => {
        if (args.length < 2) return 'Usage: div <num1> <num2>';
        const [a, b] = args.map(Number);
        if (isNaN(a) || isNaN(b)) return 'Error: Arguments must be numbers';
        if (b === 0) return 'Error: Division by zero';
        return (a / b).toString();
    },
    
    mod: (args) => {
        if (args.length < 2) return 'Usage: mod <num1> <num2>';
        const [a, b] = args.map(Number);
        if (isNaN(a) || isNaN(b)) return 'Error: Arguments must be numbers';
        if (b === 0) return 'Error: Division by zero';
        return (a % b).toString();
    },
    
    pow: (args) => {
        if (args.length < 2) return 'Usage: pow <base> <exponent>';
        const [base, exp] = args.map(Number);
        if (isNaN(base) || isNaN(exp)) return 'Error: Arguments must be numbers';
        return Math.pow(base, exp).toString();
    },
    
    sqrt: (args) => {
        if (args.length < 1) return 'Usage: sqrt <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        if (num < 0) return 'Error: Cannot calculate square root of negative number';
        return Math.sqrt(num).toString();
    },
    
    abs: (args) => {
        if (args.length < 1) return 'Usage: abs <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.abs(num).toString();
    },
    
    round: (args) => {
        if (args.length < 1) return 'Usage: round <number> [decimals]';
        const num = Number(args[0]);
        const decimals = parseInt(args[1]) || 0;
        if (isNaN(num)) return 'Error: Argument must be a number';
        return num.toFixed(decimals);
    },
    
    floor: (args) => {
        if (args.length < 1) return 'Usage: floor <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.floor(num).toString();
    },
    
    ceil: (args) => {
        if (args.length < 1) return 'Usage: ceil <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.ceil(num).toString();
    },
    
    sin: (args) => {
        if (args.length < 1) return 'Usage: sin <angle_in_radians>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.sin(num).toString();
    },
    
    cos: (args) => {
        if (args.length < 1) return 'Usage: cos <angle_in_radians>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.cos(num).toString();
    },
    
    tan: (args) => {
        if (args.length < 1) return 'Usage: tan <angle_in_radians>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.tan(num).toString();
    },
    
    log: (args) => {
        if (args.length < 1) return 'Usage: log <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        if (num <= 0) return 'Error: Logarithm undefined for non-positive numbers';
        return Math.log(num).toString();
    },
    
    log10: (args) => {
        if (args.length < 1) return 'Usage: log10 <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        if (num <= 0) return 'Error: Logarithm undefined for non-positive numbers';
        return Math.log10(num).toString();
    },
    
    exp: (args) => {
        if (args.length < 1) return 'Usage: exp <number>';
        const num = Number(args[0]);
        if (isNaN(num)) return 'Error: Argument must be a number';
        return Math.exp(num).toString();
    },
    
    pi: () => Math.PI.toString(),
    
    e: () => Math.E.toString(),
    
    // === RANDOM & GENERATORS (31-45) ===
    random: (args) => {
        const min = parseInt(args[0]) || 0;
        const max = parseInt(args[1]) || 100;
        return Math.floor(Math.random() * (max - min + 1) + min).toString();
    },
    
    uuid: () => {
        return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
            const r = Math.random() * 16 | 0;
            const v = c === 'x' ? r : (r & 0x3 | 0x8);
            return v.toString(16);
        });
    },
    
    password: (args) => {
        const length = parseInt(args[0]) || 16;
        const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*';
        let result = '';
        for (let i = 0; i < length; i++) {
            result += chars.charAt(Math.floor(Math.random() * chars.length));
        }
        return result;
    },
    
    dice: (args) => {
        const sides = parseInt(args[0]) || 6;
        const count = parseInt(args[1]) || 1;
        const rolls = [];
        for (let i = 0; i < count; i++) {
            rolls.push(Math.floor(Math.random() * sides) + 1);
        }
        return `Rolled ${count}d${sides}: [${rolls.join(', ')}] = ${rolls.reduce((a, b) => a + b, 0)}`;
    },
    
    coin: () => Math.random() < 0.5 ? 'Heads' : 'Tails',
    
    shuffle: (args) => {
        if (args.length === 0) return 'Usage: shuffle <item1> <item2> ...';
        const arr = [...args];
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]];
        }
        return arr.join(' ');
    },
    
    pick: (args) => {
        if (args.length === 0) return 'Usage: pick <item1> <item2> ...';
        return args[Math.floor(Math.random() * args.length)];
    },
    
    range: (args) => {
        const start = parseInt(args[0]) || 0;
        const end = parseInt(args[1]) || 10;
        const step = parseInt(args[2]) || 1;
        const result = [];
        for (let i = start; i <= end; i += step) {
            result.push(i);
        }
        return result.join(' ');
    },
    
    seq: (args) => {
        const start = parseInt(args[0]) || 1;
        const end = parseInt(args[1]) || 10;
        const result = [];
        for (let i = start; i <= end; i++) {
            result.push(i);
        }
        return result.join('\n');
    },
    
    fibonacci: (args) => {
        const n = parseInt(args[0]) || 10;
        if (n < 1) return 'Error: Number must be positive';
        const fib = [0, 1];
        for (let i = 2; i < n; i++) {
            fib.push(fib[i - 1] + fib[i - 2]);
        }
        return fib.slice(0, n).join(' ');
    },
    
    prime: (args) => {
        const n = parseInt(args[0]) || 10;
        if (n < 1) return 'Error: Number must be positive';
        const primes = [];
        let num = 2;
        while (primes.length < n) {
            let isPrime = true;
            for (let i = 2; i <= Math.sqrt(num); i++) {
                if (num % i === 0) {
                    isPrime = false;
                    break;
                }
            }
            if (isPrime) primes.push(num);
            num++;
        }
        return primes.join(' ');
    },
    
    isprime: (args) => {
        const n = parseInt(args[0]);
        if (isNaN(n)) return 'Usage: isprime <number>';
        if (n < 2) return 'false';
        for (let i = 2; i <= Math.sqrt(n); i++) {
            if (n % i === 0) return 'false';
        }
        return 'true';
    },
    
    factorial: (args) => {
        const n = parseInt(args[0]);
        if (isNaN(n)) return 'Usage: factorial <number>';
        if (n < 0) return 'Error: Factorial undefined for negative numbers';
        if (n > 170) return 'Error: Number too large';
        let result = 1;
        for (let i = 2; i <= n; i++) {
            result *= i;
        }
        return result.toString();
    },
    
    gcd: (args) => {
        if (args.length < 2) return 'Usage: gcd <num1> <num2>';
        let [a, b] = args.map(n => Math.abs(parseInt(n)));
        if (isNaN(a) || isNaN(b)) return 'Error: Arguments must be numbers';
        while (b) {
            [a, b] = [b, a % b];
        }
        return a.toString();
    },
    
    lcm: (args) => {
        if (args.length < 2) return 'Usage: lcm <num1> <num2>';
        let [a, b] = args.map(n => Math.abs(parseInt(n)));
        if (isNaN(a) || isNaN(b)) return 'Error: Arguments must be numbers';
        const gcd = (x, y) => { while (y) { [x, y] = [y, x % y]; } return x; };
        return ((a * b) / gcd(a, b)).toString();
    },
    
    // === STRING OPERATIONS (46-70) ===
    echo: (args) => args.join(' '),
    
    upper: (args) => args.join(' ').toUpperCase(),
    
    lower: (args) => args.join(' ').toLowerCase(),
    
    capitalize: (args) => {
        const str = args.join(' ');
        return str.charAt(0).toUpperCase() + str.slice(1).toLowerCase();
    },
    
    title: (args) => {
        return args.join(' ').replace(/\w\S*/g, txt => 
            txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()
        );
    },
    
    reverse: (args) => args.join(' ').split('').reverse().join(''),
    
    length: (args) => args.join(' ').length.toString(),
    
    wordcount: (args) => {
        const text = args.join(' ').trim();
        if (!text) return '0';
        return text.split(/\s+/).length.toString();
    },
    
    charcount: (args) => args.join('').length.toString(),
    
    repeat: (args) => {
        if (args.length < 2) return 'Usage: repeat <count> <text>';
        const count = parseInt(args[0]);
        const text = args.slice(1).join(' ');
        if (isNaN(count) || count < 0) return 'Error: Count must be a positive number';
        if (count > 1000) return 'Error: Count too large (max 1000)';
        return text.repeat(count);
    },
    
    replace: (args) => {
        if (args.length < 3) return 'Usage: replace <search> <replacement> <text>';
        const search = args[0];
        const replacement = args[1];
        const text = args.slice(2).join(' ');
        return text.split(search).join(replacement);
    },
    
    trim: (args) => args.join(' ').trim(),
    
    split: (args) => {
        if (args.length < 2) return 'Usage: split <delimiter> <text>';
        const delimiter = args[0];
        const text = args.slice(1).join(' ');
        return text.split(delimiter).join('\n');
    },
    
    join: (args) => {
        if (args.length < 2) return 'Usage: join <delimiter> <items...>';
        const delimiter = args[0];
        return args.slice(1).join(delimiter);
    },
    
    substr: (args) => {
        if (args.length < 3) return 'Usage: substr <start> <length> <text>';
        const start = parseInt(args[0]);
        const length = parseInt(args[1]);
        const text = args.slice(2).join(' ');
        return text.substr(start, length);
    },
    
    indexof: (args) => {
        if (args.length < 2) return 'Usage: indexof <search> <text>';
        const search = args[0];
        const text = args.slice(1).join(' ');
        return text.indexOf(search).toString();
    },
    
    contains: (args) => {
        if (args.length < 2) return 'Usage: contains <search> <text>';
        const search = args[0];
        const text = args.slice(1).join(' ');
        return text.includes(search) ? 'true' : 'false';
    },
    
    startswith: (args) => {
        if (args.length < 2) return 'Usage: startswith <prefix> <text>';
        const prefix = args[0];
        const text = args.slice(1).join(' ');
        return text.startsWith(prefix) ? 'true' : 'false';
    },
    
    endswith: (args) => {
        if (args.length < 2) return 'Usage: endswith <suffix> <text>';
        const suffix = args[0];
        const text = args.slice(1).join(' ');
        return text.endsWith(suffix) ? 'true' : 'false';
    },
    
    padleft: (args) => {
        if (args.length < 3) return 'Usage: padleft <length> <char> <text>';
        const length = parseInt(args[0]);
        const char = args[1];
        const text = args.slice(2).join(' ');
        return text.padStart(length, char);
    },
    
    padright: (args) => {
        if (args.length < 3) return 'Usage: padright <length> <char> <text>';
        const length = parseInt(args[0]);
        const char = args[1];
        const text = args.slice(2).join(' ');
        return text.padEnd(length, char);
    },
    
    base64encode: (args) => {
        const text = args.join(' ');
        return Buffer.from(text).toString('base64');
    },
    
    base64decode: (args) => {
        try {
            return Buffer.from(args.join(' '), 'base64').toString('utf8');
        } catch (e) {
            return 'Error: Invalid base64 string';
        }
    },
    
    urlencode: (args) => encodeURIComponent(args.join(' ')),
    
    urldecode: (args) => {
        try {
            return decodeURIComponent(args.join(' '));
        } catch (e) {
            return 'Error: Invalid URL encoded string';
        }
    },
    
    // === ENCODING & HASHING (71-80) ===
    hex: (args) => {
        const text = args.join(' ');
        return Buffer.from(text).toString('hex');
    },
    
    unhex: (args) => {
        try {
            return Buffer.from(args.join(''), 'hex').toString('utf8');
        } catch (e) {
            return 'Error: Invalid hex string';
        }
    },
    
    binary: (args) => {
        const text = args.join(' ');
        return text.split('').map(c => c.charCodeAt(0).toString(2).padStart(8, '0')).join(' ');
    },
    
    unbinary: (args) => {
        try {
            const binary = args.join('').replace(/\s/g, '');
            let result = '';
            for (let i = 0; i < binary.length; i += 8) {
                result += String.fromCharCode(parseInt(binary.substr(i, 8), 2));
            }
            return result;
        } catch (e) {
            return 'Error: Invalid binary string';
        }
    },
    
    rot13: (args) => {
        const text = args.join(' ');
        return text.replace(/[a-zA-Z]/g, c => {
            const base = c <= 'Z' ? 65 : 97;
            return String.fromCharCode((c.charCodeAt(0) - base + 13) % 26 + base);
        });
    },
    
    morse: (args) => {
        const morseCode = {
            'A': '.-', 'B': '-...', 'C': '-.-.', 'D': '-..', 'E': '.', 'F': '..-.',
            'G': '--.', 'H': '....', 'I': '..', 'J': '.---', 'K': '-.-', 'L': '.-..',
            'M': '--', 'N': '-.', 'O': '---', 'P': '.--.', 'Q': '--.-', 'R': '.-.',
            'S': '...', 'T': '-', 'U': '..-', 'V': '...-', 'W': '.--', 'X': '-..-',
            'Y': '-.--', 'Z': '--..', '0': '-----', '1': '.----', '2': '..---',
            '3': '...--', '4': '....-', '5': '.....', '6': '-....', '7': '--...',
            '8': '---..', '9': '----.', ' ': '/'
        };
        return args.join(' ').toUpperCase().split('').map(c => morseCode[c] || c).join(' ');
    },
    
    unmorse: (args) => {
        const morseToChar = {
            '.-': 'A', '-...': 'B', '-.-.': 'C', '-..': 'D', '.': 'E', '..-.': 'F',
            '--.': 'G', '....': 'H', '..': 'I', '.---': 'J', '-.-': 'K', '.-..': 'L',
            '--': 'M', '-.': 'N', '---': 'O', '.--.': 'P', '--.-': 'Q', '.-.': 'R',
            '...': 'S', '-': 'T', '..-': 'U', '...-': 'V', '.--': 'W', '-..-': 'X',
            '-.--': 'Y', '--..': 'Z', '-----': '0', '.----': '1', '..---': '2',
            '...--': '3', '....-': '4', '.....': '5', '-....': '6', '--...': '7',
            '---..': '8', '----.': '9', '/': ' '
        };
        return args.join(' ').split(' ').map(code => morseToChar[code] || code).join('');
    },
    
    ascii: (args) => {
        const text = args.join(' ');
        return text.split('').map(c => c.charCodeAt(0)).join(' ');
    },
    
    fromascii: (args) => {
        try {
            return args.map(n => String.fromCharCode(parseInt(n))).join('');
        } catch (e) {
            return 'Error: Invalid ASCII codes';
        }
    },
    
    hash: (args) => {
        const text = args.join(' ');
        let hash = 0;
        for (let i = 0; i < text.length; i++) {
            const char = text.charCodeAt(i);
            hash = ((hash << 5) - hash) + char;
            hash = hash & hash;
        }
        return Math.abs(hash).toString(16);
    },
    
    // === DATE & TIME (81-90) ===
    now: () => Date.now().toString(),
    
    timestamp: () => Math.floor(Date.now() / 1000).toString(),
    
    fromtimestamp: (args) => {
        const ts = parseInt(args[0]);
        if (isNaN(ts)) return 'Usage: fromtimestamp <unix_timestamp>';
        return new Date(ts * 1000).toString();
    },
    
    dateformat: (args) => {
        const date = new Date();
        const format = args.join(' ') || 'YYYY-MM-DD HH:mm:ss';
        return format
            .replace('YYYY', date.getFullYear())
            .replace('MM', String(date.getMonth() + 1).padStart(2, '0'))
            .replace('DD', String(date.getDate()).padStart(2, '0'))
            .replace('HH', String(date.getHours()).padStart(2, '0'))
            .replace('mm', String(date.getMinutes()).padStart(2, '0'))
            .replace('ss', String(date.getSeconds()).padStart(2, '0'));
    },
    
    dayofweek: () => {
        const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
        return days[new Date().getDay()];
    },
    
    month: () => {
        const months = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        return months[new Date().getMonth()];
    },
    
    year: () => new Date().getFullYear().toString(),
    
    calendar: (args) => {
        const now = new Date();
        const month = parseInt(args[0]) - 1 || now.getMonth();
        const year = parseInt(args[1]) || now.getFullYear();
        
        const firstDay = new Date(year, month, 1).getDay();
        const daysInMonth = new Date(year, month + 1, 0).getDate();
        
        const months = ['January', 'February', 'March', 'April', 'May', 'June',
                       'July', 'August', 'September', 'October', 'November', 'December'];
        
        let cal = `    ${months[month]} ${year}\n`;
        cal += 'Su Mo Tu We Th Fr Sa\n';
        
        let day = 1;
        for (let i = 0; i < 6; i++) {
            let week = '';
            for (let j = 0; j < 7; j++) {
                if (i === 0 && j < firstDay) {
                    week += '   ';
                } else if (day > daysInMonth) {
                    break;
                } else {
                    week += day.toString().padStart(2, ' ') + ' ';
                    day++;
                }
            }
            cal += week + '\n';
            if (day > daysInMonth) break;
        }
        
        return cal;
    },
    
    countdown: (args) => {
        if (args.length === 0) return 'Usage: countdown <YYYY-MM-DD>';
        const target = new Date(args[0]);
        if (isNaN(target.getTime())) return 'Error: Invalid date format';
        
        const diff = target - new Date();
        if (diff < 0) return 'Date is in the past';
        
        const days = Math.floor(diff / (1000 * 60 * 60 * 24));
        const hours = Math.floor((diff % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const minutes = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        
        return `${days} days, ${hours} hours, ${minutes} minutes until ${args[0]}`;
    },
    
    timezone: () => Intl.DateTimeFormat().resolvedOptions().timeZone,
    
    // === VARIABLES & SESSION (91-100) ===
    set: (args, session) => {
        if (args.length < 2) return 'Usage: set <name> <value>';
        const name = args[0];
        const value = args.slice(1).join(' ');
        session.variables[name] = value;
        return `Variable '${name}' set to '${value}'`;
    },
    
    get: (args, session) => {
        if (args.length < 1) return 'Usage: get <name>';
        const name = args[0];
        return session.variables[name] !== undefined ? session.variables[name] : `Variable '${name}' not found`;
    },
    
    unset: (args, session) => {
        if (args.length < 1) return 'Usage: unset <name>';
        const name = args[0];
        if (session.variables[name] !== undefined) {
            delete session.variables[name];
            return `Variable '${name}' deleted`;
        }
        return `Variable '${name}' not found`;
    },
    
    vars: (args, session) => {
        const vars = Object.entries(session.variables);
        if (vars.length === 0) return 'No variables set';
        return vars.map(([k, v]) => `${k}=${v}`).join('\n');
    },
    
    export: (args, session) => {
        return JSON.stringify(session.variables);
    },
    
    import: (args, session) => {
        try {
            const data = JSON.parse(args.join(' '));
            Object.assign(session.variables, data);
            return 'Variables imported successfully';
        } catch (e) {
            return 'Error: Invalid JSON';
        }
    },
    
    history: (args, session) => {
        const user = users.get(session.username);
        if (!user || user.history.length === 0) return 'No command history';
        const count = parseInt(args[0]) || 10;
        return user.history.slice(-count).map((cmd, i) => `${i + 1}. ${cmd}`).join('\n');
    },
    
    clearhistory: (args, session) => {
        const user = users.get(session.username);
        if (user) {
            user.history = [];
        }
        return 'History cleared';
    },
    
    session: (args, session, username) => {
        return `Username: ${username}\nSession ID: ${args[0] || 'hidden'}\nVariables: ${Object.keys(session.variables).length}`;
    },
    
    logout: () => '__LOGOUT__',
    
    // === ASCII ART & GRAPHICS (101-110) ===
    art: async (args) => {
        if (args.length === 0) return 'Usage: art <image_url> [width]';
        return '__ASCII_ART__' + JSON.stringify({ url: args[0], width: parseInt(args[1]) || 80 });
    },
    
    box: (args) => {
        const text = args.join(' ') || 'Hello';
        const len = text.length + 2;
        const top = '┌' + '─'.repeat(len) + '┐';
        const mid = '│ ' + text + ' │';
        const bot = '└' + '─'.repeat(len) + '┘';
        return `${top}\n${mid}\n${bot}`;
    },
    
    banner: (args) => {
        const text = args.join(' ').toUpperCase() || 'HELLO';
        const letters = {
            'A': ['  █  ', ' █ █ ', '█████', '█   █', '█   █'],
            'B': ['████ ', '█   █', '████ ', '█   █', '████ '],
            'C': [' ████', '█    ', '█    ', '█    ', ' ████'],
            'D': ['████ ', '█   █', '█   █', '█   █', '████ '],
            'E': ['█████', '█    ', '████ ', '█    ', '█████'],
            'F': ['█████', '█    ', '████ ', '█    ', '█    '],
            'G': [' ████', '█    ', '█  ██', '█   █', ' ████'],
            'H': ['█   █', '█   █', '█████', '█   █', '█   █'],
            'I': ['█████', '  █  ', '  █  ', '  █  ', '█████'],
            'J': ['█████', '   █ ', '   █ ', '█  █ ', ' ██  '],
            'K': ['█   █', '█  █ ', '███  ', '█  █ ', '█   █'],
            'L': ['█    ', '█    ', '█    ', '█    ', '█████'],
            'M': ['█   █', '██ ██', '█ █ █', '█   █', '█   █'],
            'N': ['█   █', '██  █', '█ █ █', '█  ██', '█   █'],
            'O': [' ███ ', '█   █', '█   █', '█   █', ' ███ '],
            'P': ['████ ', '█   █', '████ ', '█    ', '█    '],
            'Q': [' ███ ', '█   █', '█ █ █', '█  █ ', ' ██ █'],
            'R': ['████ ', '█   █', '████ ', '█  █ ', '█   █'],
            'S': [' ████', '█    ', ' ███ ', '    █', '████ '],
            'T': ['█████', '  █  ', '  █  ', '  █  ', '  █  '],
            'U': ['█   █', '█   █', '█   █', '█   █', ' ███ '],
            'V': ['█   █', '█   █', '█   █', ' █ █ ', '  █  '],
            'W': ['█   █', '█   █', '█ █ █', '██ ██', '█   █'],
            'X': ['█   █', ' █ █ ', '  █  ', ' █ █ ', '█   █'],
            'Y': ['█   █', ' █ █ ', '  █  ', '  █  ', '  █  '],
            'Z': ['█████', '   █ ', '  █  ', ' █   ', '█████'],
            ' ': ['     ', '     ', '     ', '     ', '     '],
            '0': [' ███ ', '█  ██', '█ █ █', '██  █', ' ███ '],
            '1': ['  █  ', ' ██  ', '  █  ', '  █  ', '█████'],
            '2': [' ███ ', '█   █', '  ██ ', ' █   ', '█████'],
            '3': ['████ ', '    █', ' ███ ', '    █', '████ '],
            '4': ['█   █', '█   █', '█████', '    █', '    █'],
            '5': ['█████', '█    ', '████ ', '    █', '████ '],
            '6': [' ███ ', '█    ', '████ ', '█   █', ' ███ '],
            '7': ['█████', '   █ ', '  █  ', ' █   ', '█    '],
            '8': [' ███ ', '█   █', ' ███ ', '█   █', ' ███ '],
            '9': [' ███ ', '█   █', ' ████', '    █', ' ███ '],
            '!': ['  █  ', '  █  ', '  █  ', '     ', '  █  '],
            '?': [' ███ ', '█   █', '  ██ ', '     ', '  █  ']
        };
        
        let result = ['', '', '', '', ''];
        for (const char of text) {
            const letter = letters[char] || letters[' '];
            for (let i = 0; i < 5; i++) {
                result[i] += letter[i] + ' ';
            }
        }
        return result.join('\n');
    },
    
    line: (args) => {
        const char = args[0] || '-';
        const length = parseInt(args[1]) || 40;
        return char.repeat(length);
    },
    
    tree: (args) => {
        const height = parseInt(args[0]) || 5;
        let tree = '';
        for (let i = 1; i <= height; i++) {
            tree += ' '.repeat(height - i) + '*'.repeat(2 * i - 1) + '\n';
        }
        tree += ' '.repeat(height - 1) + '|\n';
        return tree;
    },
    
    heart: () => `
  ██   ██
████████████
████████████
  ████████
    ████
      ██`,
    
    star: () => `
    ★
   ★★★
  ★★★★★
 ★★★★★★★
★★★★★★★★★
 ★★★★★★★
  ★★★★★
   ★★★
    ★`,
    
    smiley: () => `
  ████████
 ██      ██
██  ██  ██ ██
██        ██
██ ██  ██ ██
██  ████  ██
 ██      ██
  ████████`,
    
    table: (args) => {
        if (args.length === 0) return 'Usage: table <col1> <col2> ... (use | to separate rows)';
        const input = args.join(' ');
        const rows = input.split('|').map(r => r.trim().split(/\s+/));
        const cols = Math.max(...rows.map(r => r.length));
        const widths = [];
        
        for (let i = 0; i < cols; i++) {
            widths[i] = Math.max(...rows.map(r => (r[i] || '').length));
        }
        
        let result = '';
        rows.forEach((row, idx) => {
            result += '| ' + row.map((cell, i) => cell.padEnd(widths[i])).join(' | ') + ' |\n';
            if (idx === 0) {
                result += '|' + widths.map(w => '-'.repeat(w + 2)).join('|') + '|\n';
            }
        });
        
        return result;
    },
    
    progress: (args) => {
        const percent = parseInt(args[0]) || 50;
        const width = parseInt(args[1]) || 20;
        const filled = Math.round(width * percent / 100);
        const empty = width - filled;
        return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${percent}%`;
    },
    
    // === GAMES & FUN (111-120) ===
    rps: (args) => {
        const choices = ['rock', 'paper', 'scissors'];
        const player = args[0]?.toLowerCase();
        if (!choices.includes(player)) return 'Usage: rps <rock|paper|scissors>';
        
        const computer = choices[Math.floor(Math.random() * 3)];
        
        if (player === computer) return `You: ${player}, Computer: ${computer} - It's a tie!`;
        
        const wins = { rock: 'scissors', paper: 'rock', scissors: 'paper' };
        if (wins[player] === computer) {
            return `You: ${player}, Computer: ${computer} - You win!`;
        }
        return `You: ${player}, Computer: ${computer} - Computer wins!`;
    },
    
    guess: (args, session) => {
        if (!session.guessGame) {
            session.guessGame = {
                number: Math.floor(Math.random() * 100) + 1,
                attempts: 0
            };
            return 'I\'m thinking of a number between 1 and 100. Use "guess <number>" to guess!';
        }
        
        const guess = parseInt(args[0]);
        if (isNaN(guess)) return 'Please enter a number';
        
        session.guessGame.attempts++;
        
        if (guess === session.guessGame.number) {
            const attempts = session.guessGame.attempts;
            delete session.guessGame;
            return `Correct! You got it in ${attempts} attempts!`;
        }
        
        return guess < session.guessGame.number ? 'Higher!' : 'Lower!';
    },
    
    hangman: (args, session) => {
        const words = ['javascript', 'terminal', 'computer', 'programming', 'developer', 'keyboard', 'algorithm'];
        
        if (!session.hangman || args[0] === 'new') {
            session.hangman = {
                word: words[Math.floor(Math.random() * words.length)],
                guessed: [],
                wrong: 0
            };
        }
        
        const game = session.hangman;
        const letter = args[0]?.toLowerCase();
        
        if (letter && letter.length === 1 && /[a-z]/.test(letter)) {
            if (!game.guessed.includes(letter)) {
                game.guessed.push(letter);
                if (!game.word.includes(letter)) {
                    game.wrong++;
                }
            }
        }
        
        const display = game.word.split('').map(c => game.guessed.includes(c) ? c : '_').join(' ');
        const hangmanArt = [
            '  ┌───┐\n  │   │\n      │\n      │\n      │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n      │\n      │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n  │   │\n      │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n /│   │\n      │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n /│\\  │\n      │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n /│\\  │\n /    │\n══════╧══',
            '  ┌───┐\n  │   │\n  O   │\n /│\\  │\n / \\  │\n══════╧══'
        ];
        
        if (game.wrong >= 6) {
            const word = game.word;
            delete session.hangman;
            return `${hangmanArt[6]}\n\nGame Over! The word was: ${word}`;
        }
        
        if (!display.includes('_')) {
            delete session.hangman;
            return `${display}\n\nCongratulations! You won!`;
        }
        
        return `${hangmanArt[game.wrong]}\n\nWord: ${display}\nGuessed: ${game.guessed.join(', ') || 'none'}\nUse: hangman <letter>`;
    },
    
    trivia: async () => {
        const questions = [
            { q: 'What is the capital of France?', a: 'Paris' },
            { q: 'What year did World War II end?', a: '1945' },
            { q: 'What is the largest planet in our solar system?', a: 'Jupiter' },
            { q: 'Who wrote "Romeo and Juliet"?', a: 'Shakespeare' },
            { q: 'What is the chemical symbol for gold?', a: 'Au' },
            { q: 'How many continents are there?', a: '7' },
            { q: 'What is the speed of light in km/s (approximately)?', a: '300000' },
            { q: 'Who painted the Mona Lisa?', a: 'Da Vinci' }
        ];
        const q = questions[Math.floor(Math.random() * questions.length)];
        return `Trivia: ${q.q}\n(Answer with: answer ${q.a.toLowerCase()})`;
    },
    
    answer: (args, session) => {
        // Simple answer checker
        return `You answered: ${args.join(' ')}`;
    },
    
    fortune: () => {
        const fortunes = [
            'A beautiful, smart, and loving person will be coming into your life.',
            'A dubious friend may be an enemy in camouflage.',
            'A faithful friend is a strong defense.',
            'A fresh start will put you on your way.',
            'A golden egg of opportunity falls into your lap this month.',
            'A good time to finish up old tasks.',
            'A hunch is creativity trying to tell you something.',
            'A lifetime of happiness lies ahead of you.',
            'A light heart carries you through all the hard times.',
            'A new perspective will come with the new year.'
        ];
        return fortunes[Math.floor(Math.random() * fortunes.length)];
    },
    
    joke: () => {
        const jokes = [
            'Why do programmers prefer dark mode? Because light attracts bugs!',
            'Why did the developer go broke? Because he used up all his cache.',
            'A SQL query walks into a bar, walks up to two tables and asks... "Can I join you?"',
            'Why do Java developers wear glasses? Because they can\'t C#.',
            'There are only 10 types of people in the world: those who understand binary and those who don\'t.',
            'Why was the JavaScript developer sad? Because he didn\'t Node how to Express himself.',
            'What\'s a programmer\'s favorite hangout place? Foo Bar.',
            'Why did the programmer quit his job? Because he didn\'t get arrays.',
            'How many programmers does it take to change a light bulb? None, that\'s a hardware problem.',
            '!false - It\'s funny because it\'s true.'
        ];
        return jokes[Math.floor(Math.random() * jokes.length)];
    },
    
    quote: () => {
        const quotes = [
            '"The only way to do great work is to love what you do." - Steve Jobs',
            '"Innovation distinguishes between a leader and a follower." - Steve Jobs',
            '"Stay hungry, stay foolish." - Steve Jobs',
            '"Code is like humor. When you have to explain it, it\'s bad." - Cory House',
            '"First, solve the problem. Then, write the code." - John Johnson',
            '"Experience is the name everyone gives to their mistakes." - Oscar Wilde',
            '"The best error message is the one that never shows up." - Thomas Fuchs',
            '"Simplicity is the soul of efficiency." - Austin Freeman',
            '"Make it work, make it right, make it fast." - Kent Beck',
            '"Programming isn\'t about what you know; it\'s about what you can figure out." - Chris Pine'
        ];
        return quotes[Math.floor(Math.random() * quotes.length)];
    },
    
    magic8ball: (args) => {
        if (args.length === 0) return 'Usage: magic8ball <your question>';
        const answers = [
            'It is certain.', 'It is decidedly so.', 'Without a doubt.',
            'Yes - definitely.', 'You may rely on it.', 'As I see it, yes.',
            'Most likely.', 'Outlook good.', 'Yes.', 'Signs point to yes.',
            'Reply hazy, try again.', 'Ask again later.', 'Better not tell you now.',
            'Cannot predict now.', 'Concentrate and ask again.',
            'Don\'t count on it.', 'My reply is no.', 'My sources say no.',
            'Outlook not so good.', 'Very doubtful.'
        ];
        return `🎱 ${answers[Math.floor(Math.random() * answers.length)]}`;
    },
    
    slots: () => {
        const symbols = ['🍒', '🍋', '🍊', '🍇', '⭐', '7️⃣'];
        const result = [
            symbols[Math.floor(Math.random() * symbols.length)],
            symbols[Math.floor(Math.random() * symbols.length)],
            symbols[Math.floor(Math.random() * symbols.length)]
        ];
        
        let message = `[ ${result.join(' | ')} ]`;
        
        if (result[0] === result[1] && result[1] === result[2]) {
            message += '\n🎉 JACKPOT! All three match!';
        } else if (result[0] === result[1] || result[1] === result[2] || result[0] === result[2]) {
            message += '\n✨ Two match! Nice!';
        } else {
            message += '\n💫 Try again!';
        }
        
        return message;
    },
    
    // === UTILITIES (121-130) ===
    color: (args) => {
        if (args.length === 0) {
            const r = Math.floor(Math.random() * 256);
            const g = Math.floor(Math.random() * 256);
            const b = Math.floor(Math.random() * 256);
            const hex = '#' + [r, g, b].map(x => x.toString(16).padStart(2, '0')).join('');
            return `Random color: ${hex} (RGB: ${r}, ${g}, ${b})`;
        }
        
        const hex = args[0].replace('#', '');
        if (!/^[0-9A-Fa-f]{6}$/.test(hex)) return 'Invalid hex color. Use format: #RRGGBB';
        
        const r = parseInt(hex.substr(0, 2), 16);
        const g = parseInt(hex.substr(2, 2), 16);
        const b = parseInt(hex.substr(4, 2), 16);
        
        return `Color #${hex}\nRGB: ${r}, ${g}, ${b}\nHSL: ${rgbToHsl(r, g, b)}`;
    },
    
    ip: () => 'Your IP is determined by your browser. Use an external service for public IP.',
    
    useragent: () => 'User agent information is available in browser only.',
    
    lorem: (args) => {
        const words = parseInt(args[0]) || 50;
        const loremWords = 'lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua ut enim ad minim veniam quis nostrud exercitation ullamco laboris nisi ut aliquip ex ea commodo consequat duis aute irure dolor in reprehenderit in voluptate velit esse cillum dolore eu fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt in culpa qui officia deserunt mollit anim id est laborum'.split(' ');
        
        let result = [];
        for (let i = 0; i < words; i++) {
            result.push(loremWords[Math.floor(Math.random() * loremWords.length)]);
        }
        result[0] = result[0].charAt(0).toUpperCase() + result[0].slice(1);
        return result.join(' ') + '.';
    },
    
    countdown2: (args) => {
        const seconds = parseInt(args[0]) || 10;
        if (seconds > 60) return 'Maximum countdown is 60 seconds';
        return `Countdown started for ${seconds} seconds (visual countdown in browser)`;
    },
    
    stopwatch: () => 'Stopwatch feature available in browser interface',
    
    timer: (args) => {
        const minutes = parseInt(args[0]) || 5;
        return `Timer set for ${minutes} minutes`;
    },
    
    convert: (args) => {
        if (args.length < 3) return 'Usage: convert <value> <from> <to>\nExamples: convert 100 c f, convert 10 km mi';
        
        const value = parseFloat(args[0]);
        const from = args[1].toLowerCase();
        const to = args[2].toLowerCase();
        
        const conversions = {
            'c_f': v => v * 9/5 + 32,
            'f_c': v => (v - 32) * 5/9,
            'km_mi': v => v * 0.621371,
            'mi_km': v => v * 1.60934,
            'm_ft': v => v * 3.28084,
            'ft_m': v => v * 0.3048,
            'kg_lb': v => v * 2.20462,
            'lb_kg': v => v * 0.453592,
            'l_gal': v => v * 0.264172,
            'gal_l': v => v * 3.78541
        };
        
        const key = `${from}_${to}`;
        if (!conversions[key]) return `Unknown conversion: ${from} to ${to}`;
        
        const result = conversions[key](value);
        return `${value} ${from} = ${result.toFixed(4)} ${to}`;
    },
    
    calc2: (args) => {
        // Advanced calculator with more operations
        const expr = args.join(' ');
        return `Expression: ${expr}\n(Use calc for basic math)`;
    },
    
    sort: (args) => {
        if (args.length === 0) return 'Usage: sort <item1> <item2> ...';
        return args.sort().join('\n');
    },
    
    // === NETWORK & WEB (131-140) ===
    curl: (args) => {
        if (args.length === 0) return 'Usage: curl <url>';
        return `__FETCH__${args[0]}`;
    },
    
    ping: (args) => {
        if (args.length === 0) return 'Usage: ping <host>';
        return `Pinging ${args[0]}... (simulated)\nReply from ${args[0]}: time=${Math.floor(Math.random() * 100)}ms`;
    },
    
    wget: (args) => {
        if (args.length === 0) return 'Usage: wget <url>';
        return `Downloading ${args[0]}... (simulated)`;
    },
    
    headers: (args) => {
        if (args.length === 0) return 'Usage: headers <url>';
        return `Fetching headers for ${args[0]}... (use browser dev tools for actual headers)`;
    },
    
    dns: (args) => {
        if (args.length === 0) return 'Usage: dns <domain>';
        return `DNS lookup for ${args[0]} (simulated)\nA record: 93.184.216.34`;
    },
    
    whois: (args) => {
        if (args.length === 0) return 'Usage: whois <domain>';
        return `WHOIS lookup for ${args[0]} (use external service for real data)`;
    },
    
    status: (args) => {
        if (args.length === 0) return 'Usage: status <url>';
        return `Checking status of ${args[0]}... (simulated: 200 OK)`;
    },
    
    encode: (args) => {
        if (args.length === 0) return 'Usage: encode <text>';
        return encodeURIComponent(args.join(' '));
    },
    
    decode: (args) => {
        if (args.length === 0) return 'Usage: decode <encoded_text>';
        try {
            return decodeURIComponent(args.join(' '));
        } catch (e) {
            return 'Error: Invalid encoded string';
        }
    },
    
    json: (args) => {
        if (args.length === 0) return 'Usage: json <json_string>';
        try {
            const obj = JSON.parse(args.join(' '));
            return JSON.stringify(obj, null, 2);
        } catch (e) {
            return 'Error: Invalid JSON';
        }
    },
    
    // === SYSTEM INFO (141-150) ===
    env: () => {
        return `NODE_ENV: production\nPORT: ${process.env.PORT || 3000}\nPLATFORM: ${process.platform}`;
    },
    
    memory: () => {
        const used = process.memoryUsage();
        return `Memory Usage:\nHeap Used: ${Math.round(used.heapUsed / 1024 / 1024)}MB\nHeap Total: ${Math.round(used.heapTotal / 1024 / 1024)}MB\nRSS: ${Math.round(used.rss / 1024 / 1024)}MB`;
    },
    
    cpu: () => {
        return `CPU Architecture: ${process.arch}\nNode Version: ${process.version}`;
    },
    
    platform: () => process.platform,
    
    arch: () => process.arch,
    
    nodeversion: () => process.version,
    
    pid: () => process.pid.toString(),
    
    cwd: () => process.cwd(),
    
    pwd: () => '~ (virtual filesystem)',
    
    ls: () => 'Virtual filesystem - no files available',
    
    // === SCRIPT COMMANDS (151-155) ===
    srt: (args) => {
        if (args.length === 0) return 'Usage: srt <script_url>';
        return `__SCRIPT__${args[0]}`;
    },
    
    wait: (args) => {
        if (args.length < 2) return 'Usage: wait <number> <ms|sec|min|hour>';
        const value = parseInt(args[0]);
        const unit = args[1].toLowerCase();
        
        const multipliers = {
            'ms': 1,
            'sec': 1000,
            'min': 60000,
            'hour': 3600000
        };
        
        if (!multipliers[unit]) return 'Invalid unit. Use: ms, sec, min, hour';
        
        return `__WAIT__${value * multipliers[unit]}`;
    },
    
    run: (args, session) => {
        if (args.length === 0) return 'Usage: run <command1> && <command2> ...';
        return `Running batch: ${args.join(' ')}`;
    },
    
    alias: (args, session) => {
        if (args.length < 2) {
            const aliases = session.aliases || {};
            if (Object.keys(aliases).length === 0) return 'No aliases defined';
            return Object.entries(aliases).map(([k, v]) => `${k}=${v}`).join('\n');
        }
        
        if (!session.aliases) session.aliases = {};
        const name = args[0];
        const command = args.slice(1).join(' ');
        session.aliases[name] = command;
        return `Alias '${name}' set to '${command}'`;
    },
    
    unalias: (args, session) => {
        if (args.length === 0) return 'Usage: unalias <name>';
        if (!session.aliases || !session.aliases[args[0]]) return `Alias '${args[0]}' not found`;
        delete session.aliases[args[0]];
        return `Alias '${args[0]}' removed`;
    },
    
    // === EXTRA COMMANDS (156-165) ===
    cowsay: (args) => {
        const text = args.join(' ') || 'Moo!';
        const len = text.length;
        return `
 ${'_'.repeat(len + 2)}
< ${text} >
 ${'-'.repeat(len + 2)}
        \\   ^__^
         \\  (oo)\\_______
            (__)\\       )\\/\\
                ||----w |
                ||     ||`;
    },
    
    figlet: (args) => {
        // Simple figlet-like output
        return commands.banner(args);
    },
    
    matrix: () => {
        let output = '';
        for (let i = 0; i < 10; i++) {
            let line = '';
            for (let j = 0; j < 40; j++) {
                line += Math.random() > 0.5 ? '1' : '0';
            }
            output += line + '\n';
        }
        return output;
    },
    
    rain: () => {
        let output = '';
        const chars = ['|', '/', '\\', '|'];
        for (let i = 0; i < 8; i++) {
            let line = '';
            for (let j = 0; j < 40; j++) {
                line += Math.random() > 0.7 ? chars[Math.floor(Math.random() * chars.length)] : ' ';
            }
            output += line + '\n';
        }
        return output;
    },
    
    fire: () => {
        return `
    )  (  (    (
   (   ) ) )  )
    ) ( ( (  (
       ) ) )
        (
       ) )
      ( (
       )`;
    },
    
    wave: () => {
        return `
~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^
^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~
~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^~^`;
    },
    
    sparkle: () => {
        const sparkles = ['✨', '⭐', '🌟', '💫', '✴️'];
        let output = '';
        for (let i = 0; i < 5; i++) {
            let line = '';
            for (let j = 0; j < 20; j++) {
                line += Math.random() > 0.7 ? sparkles[Math.floor(Math.random() * sparkles.length)] : '  ';
            }
            output += line + '\n';
        }
        return output;
    },
    
    emoji: (args) => {
        const emojis = {
            'happy': '😊', 'sad': '😢', 'love': '❤️', 'fire': '🔥',
            'star': '⭐', 'sun': '☀️', 'moon': '🌙', 'rain': '🌧️',
            'snow': '❄️', 'tree': '🌲', 'flower': '🌸', 'cat': '🐱',
            'dog': '🐕', 'bird': '🐦', 'fish': '🐟', 'bug': '🐛',
            'rocket': '🚀', 'car': '🚗', 'plane': '✈️', 'ship': '🚢',
            'house': '🏠', 'office': '🏢', 'school': '🏫', 'hospital': '🏥',
            'music': '🎵', 'movie': '🎬', 'game': '🎮', 'book': '📚',
            'phone': '📱', 'computer': '💻', 'keyboard': '⌨️', 'mouse': '🖱️'
        };
        
        if (args.length === 0) {
            return 'Available emojis: ' + Object.keys(emojis).join(', ');
        }
        
        const name = args[0].toLowerCase();
        return emojis[name] || `Unknown emoji: ${name}`;
    },
    
    weather: (args) => {
        const conditions = ['☀️ Sunny', '⛅ Partly Cloudy', '☁️ Cloudy', '🌧️ Rainy', '⛈️ Stormy', '❄️ Snowy'];
        const temp = Math.floor(Math.random() * 35) + 5;
        return `Weather for ${args[0] || 'Unknown'}: ${conditions[Math.floor(Math.random() * conditions.length)]}, ${temp}°C`;
    },
    
    horoscope: (args) => {
        const signs = ['aries', 'taurus', 'gemini', 'cancer', 'leo', 'virgo', 
                      'libra', 'scorpio', 'sagittarius', 'capricorn', 'aquarius', 'pisces'];
        const sign = args[0]?.toLowerCase();
        
        if (!sign || !signs.includes(sign)) {
            return 'Usage: horoscope <sign>\nSigns: ' + signs.join(', ');
        }
        
        const predictions = [
            'Today brings new opportunities. Stay open to change.',
            'Focus on your relationships today. Communication is key.',
            'Financial matters require attention. Plan carefully.',
            'Your creativity is at its peak. Express yourself!',
            'Health and wellness should be your priority today.',
            'A surprise awaits you. Keep your eyes open.',
            'Trust your instincts today. They won\'t lead you astray.',
            'It\'s a good day for learning something new.',
            'Romance is in the air. Open your heart.',
            'Career advancement is possible. Show your skills.'
        ];
        
        return `${sign.charAt(0).toUpperCase() + sign.slice(1)}: ${predictions[Math.floor(Math.random() * predictions.length)]}`;
    },
    
    // === FINAL COMMANDS (166-170) ===
    credits: () => `
╔════════════════════════════════════════╗
║           WebTerminal Credits          ║
╠════════════════════════════════════════╣
║  Created with ❤️ using:                ║
║  • Node.js & Express                   ║
║  • Vanilla JavaScript                  ║
║  • Jimp for image processing           ║
║                                        ║
║  Deployed on Render                    ║
╚════════════════════════════════════════╝`,
    
    license: () => 'MIT License - Free to use and modify',
    
    source: () => 'Source code available on request',
    
    feedback: () => 'Send feedback to: feedback@webterminal.com',
    
    exit: () => '__LOGOUT__'
};

// Helper function for color conversion
function rgbToHsl(r, g, b) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    let h, s, l = (max + min) / 2;
    
    if (max === min) {
        h = s = 0;
    } else {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        switch (max) {
            case r: h = ((g - b) / d + (g < b ? 6 : 0)) / 6; break;
            case g: h = ((b - r) / d + 2) / 6; break;
            case b: h = ((r - g) / d + 4) / 6; break;
        }
    }
    
    return `${Math.round(h * 360)}°, ${Math.round(s * 100)}%, ${Math.round(l * 100)}%`;
}

// Command descriptions for help
const commandDescriptions = {
    help: 'Show available commands',
    man: 'Show manual for a command',
    version: 'Show version info',
    about: 'About this terminal',
    whoami: 'Show current username',
    hostname: 'Show hostname',
    date: 'Show current date',
    time: 'Show current time',
    uptime: 'Show server uptime',
    clear: 'Clear the terminal',
    calc: 'Calculate expression',
    add: 'Add numbers',
    sub: 'Subtract numbers',
    mul: 'Multiply numbers',
    div: 'Divide numbers',
    mod: 'Modulo operation',
    pow: 'Power operation',
    sqrt: 'Square root',
    abs: 'Absolute value',
    round: 'Round number',
    floor: 'Floor number',
    ceil: 'Ceiling number',
    sin: 'Sine function',
    cos: 'Cosine function',
    tan: 'Tangent function',
    log: 'Natural logarithm',
    log10: 'Base-10 logarithm',
    exp: 'Exponential function',
    pi: 'Value of PI',
    e: 'Value of E',
    random: 'Generate random number',
    uuid: 'Generate UUID',
    password: 'Generate password',
    dice: 'Roll dice',
    coin: 'Flip a coin',
    shuffle: 'Shuffle items',
    pick: 'Pick random item',
    range: 'Generate number range',
    seq: 'Generate sequence',
    fibonacci: 'Fibonacci sequence',
    prime: 'Prime numbers',
    isprime: 'Check if prime',
    factorial: 'Calculate factorial',
    gcd: 'Greatest common divisor',
    lcm: 'Least common multiple',
    echo: 'Print text',
    upper: 'Convert to uppercase',
    lower: 'Convert to lowercase',
    capitalize: 'Capitalize text',
    title: 'Title case',
    reverse: 'Reverse text',
    length: 'Text length',
    wordcount: 'Count words',
    charcount: 'Count characters',
    repeat: 'Repeat text',
    replace: 'Replace text',
    trim: 'Trim whitespace',
    split: 'Split text',
    join: 'Join items',
    substr: 'Get substring',
    indexof: 'Find index',
    contains: 'Check if contains',
    startswith: 'Check start',
    endswith: 'Check end',
    padleft: 'Pad left',
    padright: 'Pad right',
    base64encode: 'Encode to base64',
    base64decode: 'Decode from base64',
    urlencode: 'URL encode',
    urldecode: 'URL decode',
    hex: 'Convert to hex',
    unhex: 'Convert from hex',
    binary: 'Convert to binary',
    unbinary: 'Convert from binary',
    rot13: 'ROT13 cipher',
    morse: 'Convert to morse',
    unmorse: 'Convert from morse',
    ascii: 'Get ASCII codes',
    fromascii: 'Convert from ASCII',
    hash: 'Simple hash',
    now: 'Current timestamp (ms)',
    timestamp: 'Unix timestamp',
    fromtimestamp: 'Convert timestamp',
    dateformat: 'Format date',
    dayofweek: 'Current day',
    month: 'Current month',
    year: 'Current year',
    calendar: 'Show calendar',
    countdown: 'Countdown to date',
    timezone: 'Show timezone',
    set: 'Set variable',
    get: 'Get variable',
    unset: 'Delete variable',
    vars: 'List variables',
    export: 'Export variables',
    import: 'Import variables',
    history: 'Command history',
    clearhistory: 'Clear history',
    session: 'Session info',
    logout: 'Logout',
    art: 'Generate ASCII art from URL',
    box: 'Draw box around text',
    banner: 'Create text banner',
    line: 'Draw line',
    tree: 'Draw tree',
    heart: 'Draw heart',
    star: 'Draw star',
    smiley: 'Draw smiley',
    table: 'Create table',
    progress: 'Progress bar',
    rps: 'Rock Paper Scissors',
    guess: 'Number guessing game',
    hangman: 'Hangman game',
    trivia: 'Trivia question',
    answer: 'Answer trivia',
    fortune: 'Get fortune',
    joke: 'Tell a joke',
    quote: 'Inspirational quote',
    magic8ball: 'Magic 8 ball',
    slots: 'Slot machine',
    color: 'Color info/random',
    ip: 'IP info',
    useragent: 'User agent info',
    lorem: 'Lorem ipsum text',
    countdown2: 'Visual countdown',
    stopwatch: 'Stopwatch',
    timer: 'Set timer',
    convert: 'Unit conversion',
    calc2: 'Advanced calculator',
    sort: 'Sort items',
    curl: 'Fetch URL',
    ping: 'Ping host',
    wget: 'Download URL',
    headers: 'Get headers',
    dns: 'DNS lookup',
    whois: 'WHOIS lookup',
    status: 'Check URL status',
    encode: 'Encode text',
    decode: 'Decode text',
    json: 'Format JSON',
    env: 'Environment info',
    memory: 'Memory usage',
    cpu: 'CPU info',
    platform: 'Platform info',
    arch: 'Architecture',
    nodeversion: 'Node.js version',
    pid: 'Process ID',
    cwd: 'Current directory',
    pwd: 'Print working dir',
    ls: 'List files',
    srt: 'Run script from URL',
    wait: 'Wait/delay',
    run: 'Run batch commands',
    alias: 'Create alias',
    unalias: 'Remove alias',
    cowsay: 'Cow says...',
    figlet: 'ASCII text art',
    matrix: 'Matrix effect',
    rain: 'Rain effect',
    fire: 'Fire ASCII art',
    wave: 'Wave effect',
    sparkle: 'Sparkle effect',
    emoji: 'Get emoji',
    weather: 'Weather (simulated)',
    horoscope: 'Daily horoscope',
    credits: 'Show credits',
    license: 'License info',
    source: 'Source code',
    feedback: 'Send feedback',
    exit: 'Exit terminal'
};

// Command manuals
const commandManuals = {
    help: `
HELP - Display available commands

USAGE:
    help [page]

DESCRIPTION:
    Shows a list of available commands, 10 per page.
    
EXAMPLES:
    help        Show first page
    help 2      Show second page
    help 10     Show tenth page`,

    art: `
ART - Generate ASCII art from image URL

USAGE:
    art <image_url> [width]

DESCRIPTION:
    Downloads an image from the given URL and converts it to ASCII art.
    
PARAMETERS:
    image_url   URL of the image to convert
    width       Width of output in characters (default: 80)
    
EXAMPLES:
    art https://example.com/image.jpg
    art https://example.com/image.png 60`,

    srt: `
SRT - Execute script from URL

USAGE:
    srt <script_url>

DESCRIPTION:
    Fetches and executes a script from the given URL.
    Scripts contain one command per line.
    
SCRIPT COMMANDS:
    wait <n> <unit>   Wait for specified time
                      Units: ms, sec, min, hour
    
EXAMPLES:
    srt https://example.com/script.txt`,

    wait: `
WAIT - Pause execution

USAGE:
    wait <number> <unit>

DESCRIPTION:
    Pauses script execution for the specified time.
    Only works within scripts.
    
UNITS:
    ms      Milliseconds
    sec     Seconds
    min     Minutes
    hour    Hours
    
EXAMPLES:
    wait 100 ms
    wait 5 sec
    wait 1 min`
};

app.listen(PORT, () => {
    console.log(`WebTerminal server running on port ${PORT}`);
});