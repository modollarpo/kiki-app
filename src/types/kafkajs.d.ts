declare module 'kafkajs' {
  export interface KafkaRetryOptions {
    initialRetryTime?: number;
    retries?: number;
    maxRetryTime?: number;
    factor?: number;
    multiplier?: number;
  }

  export interface KafkaConfig {
    clientId?: string;
    brokers: string[];
    retry?: KafkaRetryOptions;
    ssl?: boolean;
    sasl?: Record<string, unknown>;
    connectionTimeout?: number;
    requestTimeout?: number;
  }

  export interface KafkaMessage {
    key?: Buffer | string | null;
    value: Buffer | string | null;
    headers?: Record<string, Buffer | string | (Buffer | string)[] | undefined>;
    timestamp?: string;
    partition?: number;
  }

  export interface KafkaProducer {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    send(record: { topic: string; messages: KafkaMessage[]; acks?: number; timeout?: number }): Promise<unknown>;
  }

  export interface KafkaEachMessagePayload {
    topic: string;
    partition: number;
    message: {
      key: Buffer | null;
      value: Buffer | null;
      offset: string;
      timestamp: string;
      headers?: Record<string, Buffer | string | (Buffer | string)[] | undefined>;
    };
  }

  export interface KafkaConsumer {
    connect(): Promise<void>;
    disconnect(): Promise<void>;
    subscribe(subscription: { topic: string | RegExp; fromBeginning?: boolean }): Promise<void>;
    run(config: { eachMessage?: (payload: KafkaEachMessagePayload) => Promise<void> }): Promise<void>;
  }

  export class Kafka {
    constructor(opts: KafkaConfig);
    producer(opts?: Record<string, unknown>): KafkaProducer;
    consumer(opts: { groupId: string } & Record<string, unknown>): KafkaConsumer;
  }
}
