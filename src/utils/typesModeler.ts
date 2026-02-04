import { FormType } from "@formio/react";

export interface ProcessDefinition {
    id: string;
    key: string;
    name?: string;
    version: number;
    deploymentId?: string;
}

export interface Resource {
    id: string;
    name: string;
    deploymentId: string;
}

export interface TaskDefinition {
    id?: number;
    task_def_id?: string;
    task_def_key: string;
    task_def_name: string;
    schema_json?: string | FormType;
    process_def_id?: string;
    is_active?: boolean;
    created_by?: string;
    created_date?: string;
    modified_by?: string;
    modified_date?: string;
}

export interface ExpandedDivisionsState {
    [key: string]: boolean;
}

export interface ProcessesByDivisionState {
    [key: string]: ProcessDefinition[];
}

export interface BpmnModelerConfig {
    camundaApiUrl: string;
    tasksApiUrl?: string;
    credentials: string;
    fileName: string;
}

export interface MainModellerProps {
    onProcessSelect?: (processDefinition: ProcessDefinition) => void;
}