import React, { useState, useEffect, useRef, useCallback } from "react";
import { FormBuilder as FormioFormBuilder } from "@formio/js";
import {
    FormType,
    TaskDefinition,
    COMPONENT_TYPES,
    createEmptyFormSchema,
    validateFormSchema,
    FormComponent,
} from "./typesBuilder";

// API Configuration
const API_CONFIG = {
    TASKS_URL:
        "https://mirorim.ddns.net:5003/api/list?database=db_configure&table=db_conf_task",
    USER_TASK_URL:
        "https://mirorim.ddns.net:5003/api/list?database=db_configure&table=db_conf_task",
    TASKS_URL2:
        "https://mirorim.ddns.net:5003/api/list?database=db_configure_form&table=db_conf_task_form",
    USER_TASK_URL2:
        "https://mirorim.ddns.net:5003/api/list?database=db_configure_form&table=db_conf_task_form",
    UPDATE_TASK_URL: "https://mirorim.ddns.net:5003/api/update",
    INSERT_TASK_URL: "https://mirorim.ddns.net:5003/api/insert",
};

// Camunda Configuration
const CAMUNDA_CONFIG = {
    API_URL: "https://mirorim.ddns.net:6789/api/engine-rest",
    CREDENTIALS: "demo:demo",
};

export const useFormBuilder = () => {
    // State management
    const [schema, setSchema] = useState<FormType>(createEmptyFormSchema());
    const [tasks, setTasks] = useState<{
        data: TaskDefinition[];
        loading: boolean;
        error: string | null;
    }>({ data: [], loading: false, error: null });
    const [userTasks, setUserTasksState] = useState<TaskDefinition[]>([]);
    const [selectedUserTask, setSelectedUserTask] =
        useState<TaskDefinition | null>(null);

    // Refs
    const builderRef = useRef<HTMLDivElement>(null);
    const formBuilderInstance = useRef<any>(null);
    const schemaRef = useRef(schema);

    // Update schemaRef when schema changes
    useEffect(() => {
        schemaRef.current = schema;
    }, [schema]);

    // Validate and normalize task data
    const isValidTask = (task: any): task is TaskDefinition => {
        return (
            task &&
            typeof task.task_def_key === "string" &&
            (task.schema_json === undefined ||
                typeof task.schema_json === "string" ||
                typeof task.schema_json === "object")
        );
    };

    // Custom setUserTasks implementation
    const setUserTasks = useCallback((tasks: any[]) => {
        const validTasks = tasks.filter(isValidTask);

        const normalizedTasks = validTasks
            .map((task) => ({
                ...task,
                task_def_name:
                    task.task_def_name || `Task ${task.task_def_key}`,
                schema_json: task.schema_json || createEmptyFormSchema(),
            }))
            .sort((a, b) => a.task_def_name.localeCompare(b.task_def_name));

        setUserTasksState((prevTasks) => {
            // Only update if the tasks are actually different
            if (JSON.stringify(prevTasks) !== JSON.stringify(normalizedTasks)) {
                return normalizedTasks;
            }
            return prevTasks;
        });

        // Reset selected task if it's no longer in the list
        setSelectedUserTask((prev) => {
            if (
                prev &&
                !normalizedTasks.some(
                    (t) => t.task_def_key === prev.task_def_key,
                )
            ) {
                return null;
            }
            return prev;
        });
    }, []);

    // Fetch tasks from API using Promise.all
    const fetchTasks = useCallback(async () => {
        setTasks((prev) => ({ ...prev, loading: true, error: null }));

        try {
            // Fetch both TASKS_URL and TASKS_URL2 concurrently using Promise.all
            const [tasksResponse, tasks2Response] = await Promise.all([
                fetch(API_CONFIG.TASKS_URL),
                fetch(API_CONFIG.TASKS_URL2)
            ]);

            // Check if both responses are ok
            if (!tasksResponse.ok) {
                throw new Error(`TASKS_URL error! Status: ${tasksResponse.status}`);
            }
            if (!tasks2Response.ok) {
                throw new Error(`TASKS_URL2 error! Status: ${tasks2Response.status}`);
            }

            // Parse both responses concurrently
            const [tasksData, tasks2Data] = await Promise.all([
                tasksResponse.json(),
                tasks2Response.json()
            ]);

            // Normalize both datasets to arrays
            const normalizedTasksData = Array.isArray(tasksData) ? tasksData : (tasksData?.data || []);
            const normalizedTasks2Data = Array.isArray(tasks2Data) ? tasks2Data : (tasks2Data?.data || []);

            // Combine both datasets
            const combinedData = [...normalizedTasksData, ...normalizedTasks2Data];

            setTasks({
                data: combinedData,
                loading: false,
                error: null,
            });
        } catch (error) {
            console.error("Error fetching tasks:", error);
            setTasks({
                data: [],
                loading: false,
                error:
                    error instanceof Error
                        ? error.message
                        : "Failed to fetch tasks",
            });
        }
    }, []);

    // Form component operations
    const addFormComponent = useCallback((componentType: string) => {
        const newComponent: FormComponent = {
            type: componentType,
            key: `${componentType}_${Date.now()}`,
            label: `New ${componentType}`,
            input: true,
        };

        setSchema((prev) => ({
            ...prev,
            components: [...prev.components, newComponent],
        }));
    }, []);

    const removeFormComponent = useCallback((componentKey: string) => {
        setSchema((prev) => ({
            ...prev,
            components: prev.components.filter((c) => c.key !== componentKey),
        }));
    }, []);

    const updateFormComponent = useCallback(
        (componentKey: string, updates: Partial<FormComponent>) => {
            setSchema((prev) => ({
                ...prev,
                components: prev.components.map((c) =>
                    c.key === componentKey ? { ...c, ...updates } : c,
                ),
            }));
        },
        [],
    );

    // Task schema operations
    const loadTaskSchema = useCallback(
        async (taskId: number) => {
            const task = tasks.data.find((t) => t.id === taskId);
            if (!task?.schema_json) {
                alert("No schema found for the selected task");
                return;
            }

            try {
                const parsedSchema =
                    typeof task.schema_json === "string"
                        ? JSON.parse(task.schema_json)
                        : task.schema_json;

                if (!validateFormSchema(parsedSchema)) {
                    throw new Error("Invalid task schema");
                }

                setSchema(parsedSchema);
                setSelectedUserTask(task);
            } catch (error) {
                console.error("Error parsing schema:", error);
                alert("Error loading form schema: Invalid format");
            }
        },
        [tasks.data],
    );

    // User task operations
    const fetchUserTasks = useCallback(async (processDefinitionId: string) => {
        try {
            const response = await fetch(
                `${CAMUNDA_CONFIG.API_URL}/process-definition/${processDefinitionId}/user-tasks`,
                {
                    headers: {
                        Authorization: `Basic ${btoa(CAMUNDA_CONFIG.CREDENTIALS)}`,
                    },
                },
            );

            if (!response.ok) {
                throw new Error(`HTTP error! Status: ${response.status}`);
            }

            const data = await response.json();
            setUserTasks(data);
            return data;
        } catch (error) {
            console.error("Error fetching user tasks:", error);
            setUserTasks([]);
            throw error;
        }
    }, []);

    const fetchUserTaskSchema = useCallback(
        async (userTaskKey: string, processDefinitionId: string) => {
            try {
                console.log(`Fetching user task schema for: ${userTaskKey}`);

                // Fetch both USER_TASK_URL and USER_TASK_URL2 concurrently using Promise.all
                const [userTaskResponse, userTask2Response] = await Promise.all([
                    fetch(API_CONFIG.USER_TASK_URL),
                    fetch(API_CONFIG.USER_TASK_URL2)
                ]);

                // Check if both responses are ok
                if (!userTaskResponse.ok) {
                    throw new Error(
                        `USER_TASK_URL error! Status: ${userTaskResponse.status}`,
                    );
                }
                if (!userTask2Response.ok) {
                    throw new Error(
                        `USER_TASK_URL2 error! Status: ${userTask2Response.status}`,
                    );
                }

                // Parse both responses concurrently
                const [userTaskData, userTask2Data] = await Promise.all([
                    userTaskResponse.json(),
                    userTask2Response.json()
                ]);

                console.log("userTaskData:", userTaskData);
                console.log("userTask2Data:", userTask2Data);

                // Normalize both datasets to arrays
                const normalizedUserTaskData = Array.isArray(userTaskData) ? userTaskData : (userTaskData?.data || []);
                const normalizedUserTask2Data = Array.isArray(userTask2Data) ? userTask2Data : (userTask2Data?.data || []);

                // Combine both datasets and search for matching task
                const combinedData = [...normalizedUserTaskData, ...normalizedUserTask2Data];
                const matchingTask = combinedData.find(
                    (task: any) => task.task_def_key === userTaskKey,
                );

                console.log("matchingTask:", matchingTask);

                if (!matchingTask) {
                    console.warn(
                        `Task ${userTaskKey} tidak ditemukan dalam database.`,
                    );
                    return {
                        schema: createEmptyFormSchema(),
                        eventJson: null,
                    };
                }

                let eventJson = null;
                try {
                    eventJson =
                        typeof matchingTask.event_json === "string"
                            ? JSON.parse(matchingTask.event_json)
                            : matchingTask.event_json;
                } catch (parseError) {
                    console.warn("Error parsing event_json:", parseError);
                }

                let parsedSchema = null;
                console.log(
                    "matchingTask.schema_json:",
                    matchingTask.schema_json,
                );
                try {
                    parsedSchema = matchingTask.schema_json;
                } catch (parseError) {
                    console.warn("Error parsing schema_json:", parseError);
                    parsedSchema = createEmptyFormSchema();
                }

                // Pastikan parsedSchema tetap objek jika sudah berupa objek
                if (typeof parsedSchema !== "object" || parsedSchema === null) {
                    parsedSchema = createEmptyFormSchema();
                }

                setSchema(parsedSchema);
                setSelectedUserTask({
                    task_def_key: userTaskKey,
                    task_def_name: matchingTask.task_def_name || `Task ${userTaskKey}`,
                    schema_json: parsedSchema,
                    proc_def_key: processDefinitionId,
                    event_json: eventJson,
                });

                return {
                    schema: parsedSchema,
                    eventJson: eventJson,
                };
            } catch (error) {
                console.error("Error fetching user task schema:", error);
                setSchema(createEmptyFormSchema());
                setSelectedUserTask(null);
                return {
                    schema: createEmptyFormSchema(),
                    eventJson: null,
                };
            }
        },
        [],
    );

    const saveFormSchema = useCallback(
        async (
            processDefinitionId: string,
            taskDefKey: string,
            schema: FormType,
        ) => {
            console.log("process Definition Id", processDefinitionId);
            console.log("Task Def Key", taskDefKey);
            try {
                // First, check if a schema already exists for this task in both databases
                const [userTaskResponse, userTask2Response] = await Promise.all([
                    fetch(API_CONFIG.USER_TASK_URL),
                    fetch(API_CONFIG.USER_TASK_URL2)
                ]);

                // Check if both responses are ok
                if (!userTaskResponse.ok) {
                    throw new Error(
                        `USER_TASK_URL error! Status: ${userTaskResponse.status}`,
                    );
                }
                if (!userTask2Response.ok) {
                    throw new Error(
                        `USER_TASK_URL2 error! Status: ${userTask2Response.status}`,
                    );
                }

                // Parse both responses concurrently
                const [userTaskData, userTask2Data] = await Promise.all([
                    userTaskResponse.json(),
                    userTask2Response.json()
                ]);
                
                console.log("processDefinitionId:", processDefinitionId);
                console.log("userTaskData:", userTaskData);
                console.log("userTask2Data:", userTask2Data);

                // Normalize both datasets to arrays
                const normalizedUserTaskData = Array.isArray(userTaskData) ? userTaskData : (userTaskData?.data || []);
                const normalizedUserTask2Data = Array.isArray(userTask2Data) ? userTask2Data : (userTask2Data?.data || []);

                // Combine both datasets and search for existing task
                const combinedData = [...normalizedUserTaskData, ...normalizedUserTask2Data];
                const existingTask = combinedData.find(
                    (task: any) => task.task_def_key === taskDefKey
                );
                
                console.log("Existing", existingTask);
                
                // Determine which database the existing task came from
                let targetDatabase = "db_configure";
                let targetTable = "db_conf_task";
                
                if (existingTask) {
                    // Check if the existing task is from the second database
                    const isFromSecondDb = normalizedUserTask2Data.some(
                        (task: any) => task.task_def_key === taskDefKey
                    );
                    
                    if (isFromSecondDb) {
                        targetDatabase = "db_configure_form";
                        targetTable = "db_conf_task_form";
                    }
                    
                    console.log(`Existing task found in database: ${targetDatabase}, table: ${targetTable}`);
                }
                
                // Prepare data for saving
                const procDefKey = processDefinitionId.split(":")[0];
                const saveData = {
                    task_def_key: taskDefKey,
                    proc_def_key: procDefKey,
                    schema_json: JSON.stringify(schema),
                };
                
                let response;
                if (existingTask) {
                    // Update existing record in the correct database and table
                    response = await fetch(API_CONFIG.UPDATE_TASK_URL, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            database: targetDatabase,
                            table: targetTable,
                            column: "task_def_key",
                            value: taskDefKey,
                            updatedData: {
                                schema_json: JSON.stringify(schema),
                            },
                        }),
                    });
                    console.log(`Update response for ${targetDatabase}.${targetTable}:`, response);
                } else {
                    // Insert new record in the default database
                    response = await fetch(API_CONFIG.INSERT_TASK_URL, {
                        method: "POST",
                        headers: {
                            "Content-Type": "application/json",
                        },
                        body: JSON.stringify({
                            database: targetDatabase,
                            table: targetTable,
                            data: saveData,
                        }),
                    });
                    console.log(`Insert response for ${targetDatabase}.${targetTable}:`, response);
                }
                
                if (!response.ok) {
                    const errorData = await response.json();
                    throw new Error(
                        errorData.error || "Failed to save form schema",
                    );
                }
                
                return await response.json();
            } catch (error) {
                console.error("Error saving form schema:", error);
                throw error;
            }
        },
        [],
    );

    // Initialize Form Builder
    useEffect(() => {
        if (!builderRef.current || formBuilderInstance.current) return;

        const builder = new FormioFormBuilder(
            builderRef.current,
            schemaRef.current,
            {
                builder: {
                    basic: { default: true },
                    advanced: { default: true },
                    layout: { default: true },
                },
            },
        );

        formBuilderInstance.current = builder;

        // Listener perubahan schema dari builder
        builder.instance.on("change", () => {
            const updatedSchema = builder.instance.schema;

            if (
                JSON.stringify(updatedSchema) !==
                JSON.stringify(schemaRef.current)
            ) {
                schemaRef.current = updatedSchema;
                setSchema(updatedSchema);
            }
        });

        // Fungsi untuk memperbarui schema dari luar
        (builderRef.current as any).setSchema = (newSchema: FormType) => {
            if (!formBuilderInstance.current) return;

            schemaRef.current = newSchema;
            setSchema(newSchema);

            const builderInstance = formBuilderInstance.current.instance;
            if (
                JSON.stringify(builderInstance.schema) !==
                JSON.stringify(newSchema)
            ) {
                builderInstance.schema = newSchema;
                builderInstance.redraw();
            }
        };

        return () => {
            builder.instance?.destroy();
            formBuilderInstance.current = null;
        };
    }, [setSchema]);

    useEffect(() => {
        if (!formBuilderInstance.current) return;

        const builderInstance = formBuilderInstance.current.instance;

        if (JSON.stringify(builderInstance.schema) !== JSON.stringify(schema)) {
            console.log("🔄 Updating Form Builder Schema...");
            builderInstance.setForm(schema); // ✅ Gunakan setForm() untuk update schema
        }
    }, [schema]); // ⚡️ Akan otomatis dijalankan setiap kali schema berubah

    // Initial data fetch
    useEffect(() => {
        fetchTasks();
    }, [fetchTasks]);

    return {
        schema,
        setSchema,
        tasks: tasks.data,
        tasksLoading: tasks.loading,
        tasksError: tasks.error,
        userTasks,
        selectedUserTask,
        builderRef,
        addFormComponent,
        removeFormComponent,
        updateFormComponent,
        loadTaskSchema,
        fetchTasks,
        fetchUserTasks,
        fetchUserTaskSchema,
        setUserTasks,
        COMPONENT_TYPES,
        saveFormSchema,
    };
};

export default useFormBuilder;

