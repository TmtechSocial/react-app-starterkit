// typesBuilder.ts
export interface FormComponentOption {
    value: string;
    label: string;
}

export interface FormComponent {
    type: string;
    key: string;
    label: string;
    input: boolean;
    placeholder?: string;
    action?: string;
    data?: {
        values?: FormComponentOption[];
    };
    validate?: {
        required?: boolean;
        maxLength?: number;
        minLength?: number;
        pattern?: string;
    };
}

export interface FormType {
    display: string;
    components: FormComponent[];
}

export interface ProcessDefinition {
    id: string;
    key: string;
    name: string;
}

export interface TaskDefinition {
    id: number;
    task_def_id: string;
    task_def_key: string;
    task_def_name: string;
    proc_def_key: string;
    event_json: string;
    schema_json: string | FormType;
    is_active?: boolean;
}

export const COMPONENT_TYPES = [
    'textfield', 
    'textarea', 
    'email', 
    'select', 
    'number', 
    'checkbox', 
    'radio', 
    'date', 
    'button'
];

export function validateFormSchema(schema: FormType): boolean {
    if (!schema || !schema.components) return false;
    
    const hasInputComponent = schema.components.some(
        component => component.input === true
    );
    
    const hasSubmitButton = schema.components.some(
        component => component.action === 'submit'
    );
    
    return hasInputComponent && hasSubmitButton;
}

export function createEmptyFormSchema(): FormType {
    return {
        display: 'form',
        components: []
    };
}