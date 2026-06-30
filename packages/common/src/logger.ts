import { Injectable, LoggerService, Scope } from '@nestjs/common';
import { getCorrelationId } from './correlation';

@Injectable({ scope: Scope.TRANSIENT })
export class OrderFlowLogger implements LoggerService {
  private context: string;

  constructor(context?: string) {
    this.context = context || '';
  }

  setContext(context: string) {
    this.context = context;
  }

  private writeLog(level: string, message: any, stackOrContext?: string, context?: string) {
    const timestamp = new Date().toISOString();
    const serviceName = process.env.SERVICE_NAME || 'unknown-service';
    const isJson = process.env.LOG_FORMAT !== 'text';

    // Determine context and message/stack
    let logContext = this.context;
    let logMessage = message;
    let errorStack: string | undefined;

    if (level === 'error') {
      if (stackOrContext) {
        errorStack = stackOrContext;
      }
      if (context) {
        logContext = context;
      }
    } else {
      if (stackOrContext) {
        logContext = stackOrContext;
      }
    }

    // Format message if it's an object
    if (typeof logMessage === 'object' && logMessage !== null) {
      logMessage = JSON.stringify(logMessage);
    }

    const correlationId = getCorrelationId() || '';

    if (isJson) {
      const payload = {
        timestamp,
        level,
        service: serviceName,
        context: logContext || undefined,
        message: logMessage,
        correlationId: correlationId || undefined,
        stack: errorStack || undefined,
      };
      
      const output = JSON.stringify(payload);
      if (level === 'error') {
        process.stderr.write(output + '\n');
      } else {
        process.stdout.write(output + '\n');
      }
    } else {
      // Readable text format for local development
      const colorReset = '\x1b[0m';
      let colorCode = '\x1b[32m'; // green for info

      if (level === 'warn') {
        colorCode = '\x1b[33m'; // yellow
      } else if (level === 'error') {
        colorCode = '\x1b[31m'; // red
      } else if (level === 'debug') {
        colorCode = '\x1b[36m'; // cyan
      } else if (level === 'verbose') {
        colorCode = '\x1b[35m'; // magenta
      }

      const formattedContext = logContext ? `[${logContext}] ` : '';
      const formattedCorrelation = correlationId ? `(CorrelationId: ${correlationId}) ` : '';
      const textOutput = `${colorCode}[${level.toUpperCase()}]${colorReset} ${timestamp} [${serviceName}] ${formattedContext}${formattedCorrelation}${logMessage}`;

      if (level === 'error') {
        process.stderr.write(textOutput + '\n');
        if (errorStack) {
          process.stderr.write(errorStack + '\n');
        }
      } else {
        process.stdout.write(textOutput + '\n');
      }
    }
  }

  log(message: any, context?: string) {
    this.writeLog('info', message, context);
  }

  error(message: any, stack?: string, context?: string) {
    this.writeLog('error', message, stack, context);
  }

  warn(message: any, context?: string) {
    this.writeLog('warn', message, context);
  }

  debug(message: any, context?: string) {
    this.writeLog('debug', message, context);
  }

  verbose(message: any, context?: string) {
    this.writeLog('verbose', message, context);
  }
}
