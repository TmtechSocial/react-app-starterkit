import React, { useState, useEffect, useRef } from "react";
import { Form, FormBuilder, FormType } from "@formio/react";
import {
    Card,
    Dropdown,
    Container,
    Button,
    Row,
    Col,
    Badge,
    Collapse,
    Spinner,
} from "react-bootstrap";
import ReactJson from "@microlink/react-json-view";
import "../styles/Builder.css";

// Import BPMN related dependencies
import BpmnModeler from "bpmn-js/lib/Modeler";
import TokenSimulationModule from "bpmn-js-token-simulation";
import {
    BpmnPropertiesPanelModule,
    BpmnPropertiesProviderModule,
    CamundaPlatformPropertiesProviderModule,
} from "bpmn-js-properties-panel";
import camundaModdleDescriptor from "camunda-bpmn-moddle/resources/camunda.json";
import AddExporter from "@bpmn-io/add-exporter";
import download from "downloadjs";

// Import BPMN CSS
import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import "bpmn-js-token-simulation/assets/css/bpmn-js-token-simulation.css";
import "@bpmn-io/properties-panel/dist/assets/properties-panel.css";

// Import icons
import {
    FaDownload,
    FaUpload,
    FaCloudUploadAlt,
    FaEye,
    FaEyeSlash,
    FaColumns,
    FaTimes,
    FaChevronDown,
    FaChevronRight,
    FaSync,
} from "react-icons/fa";

interface ProcessDefinition {
    id: string;
    key: string;
    name?: string;
    version: number;
    deploymentId?: string;
}

interface Resource {
    id: string;
    name: string;
    deploymentId: string;
}

interface ExpandedDivisionsState {
    [key: string]: boolean;
}

interface ProcessesByDivisionState {
    [key: string]: Array<ProcessDefinition>;
}

// New interface for task definitions from API
interface TaskDefinition {
    id: number;
    task_def_id: string;
    task_def_key: string;
    task_def_name: string;
    schema_json: string;
    process_def_id?: string;
    is_active?: boolean;
    created_by?: string;
    created_date?: string;
    modified_by?: string;
    modified_date?: string;
}

// Example BPMN diagram
const exampleBPMN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" id="Definitions_1" targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="false">
    <bpmn:startEvent id="StartEvent_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="_BPMNShape_StartEvent_2" bpmnElement="StartEvent_1">
        <dc:Bounds x="173" y="102" width="36" height="36" />
      </bpmndi:BPMNShape>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

// Form schema options
const dummySchemas: Record<string, FormType> = {
    default: {
        display: "form",
        components: [
            {
                type: "button",
                action: "submit",
                label: "Submit",
                input: true,
                key: "submit",
            },
        ],
    },
    contactForm: {
        display: "form",
        components: [
            {
                type: "textfield",
                key: "name",
                label: "Name",
                input: true,
            },
            {
                type: "email",
                key: "email",
                label: "Email",
                input: true,
            },
            {
                type: "button",
                action: "submit",
                label: "Submit",
                input: true,
                key: "submit",
            },
        ],
    },
    feedbackForm: {
        display: "form",
        components: [
            {
                type: "textarea",
                key: "feedback",
                label: "Feedback",
                input: true,
            },
            {
                type: "button",
                action: "submit",
                label: "Submit",
                input: true,
                key: "submit",
            },
        ],
    },
};

const Builder: React.FC = () => {
    // Form builder state
    const [schema, setSchema] = useState<FormType>(dummySchemas.default);

    // BPMN Modeler state
    const [modeler, setModeler] = useState<any>(null);
    const [bpmnDeployments, setBpmnDeployments] = useState<ProcessDefinition[]>(
        [],
    );
    const [divisions, setDivisions] = useState<string[]>([]);
    const [selectedDivision, setSelectedDivision] = useState<string | null>(
        null,
    );
    const [showProperties, setShowProperties] = useState<boolean>(false);
    const [showDivisions, setShowDivisions] = useState<boolean>(false);

    // Expanded divisions state
    const [expandedDivisions, setExpandedDivisions] =
        useState<ExpandedDivisionsState>({});
    // Process deployments by division
    const [processesByDivision, setProcessesByDivision] =
        useState<ProcessesByDivisionState>({});
    // Search term for filtering divisions
    const [searchTerm, setSearchTerm] = useState<string>("");
    // Loading state
    const [isLoading, setIsLoading] = useState<boolean>(false);
    // Currently selected process
    const [selectedProcess, setSelectedProcess] =
        useState<ProcessDefinition | null>(null);

    // New state for user tasks from API
    const [userTasks, setUserTasks] = useState<TaskDefinition[]>([]);
    const [filteredUserTasks, setFilteredUserTasks] = useState<
        TaskDefinition[]
    >([]);
    const [userTasksLoading, setUserTasksLoading] = useState<boolean>(false);

    // Refs for DOM elements
    const canvasRef = useRef<HTMLDivElement>(null);
    const propertiesPanelRef = useRef<HTMLDivElement>(null);
    const divisionsListRef = useRef<HTMLDivElement>(null);

    // Camunda API settings
    const camundaApiUrl = "https://mirorim.ddns.net:6789/api/engine-rest";
    const tasksApiUrl =
        "https://mirorim.ddns.net:5003/api/list?database=db_configure&table=db_conf_task";
    const fileName = "diagram.bpmn";
    const credentials = "demo:demo"; // Replace with actual credentials in production

    // Initialize form builder
    const handleSchemaChange = (schemaKey: string): void => {
        setSchema(dummySchemas[schemaKey]);
    };

    const onFormChange = (newSchema: FormType): void => {
        console.log("Form schema changed:", newSchema); // Tambahkan log untuk debugging
        setSchema(newSchema);
    };

    // Function to fetch user tasks from API
    const fetchUserTasks = (): void => {
        setUserTasksLoading(true);

        fetch(tasksApiUrl)
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`HTTP error! Status: ${response.status}`);
                }
                return response.json();
            })
            .then((data: TaskDefinition[]) => {
                setUserTasks(data);
            })
            .catch((error) => {
                console.error("Error fetching user tasks:", error);
                alert(`Error fetching user tasks: ${error.message}`);
            })
            .finally(() => {
                setUserTasksLoading(false);
            });
    };

    // Function to filter user tasks based on selected division
    useEffect(() => {
        if (selectedProcess && userTasks.data) {
            const processKey = selectedProcess.key;
            const matchingTasks = userTasks.data.filter((task) =>
                task.task_def_key.includes(processKey),
            );
            console.log("matchingTasks", matchingTasks);
            setFilteredUserTasks(matchingTasks);
        }
    }, [selectedProcess, selectedDivision, userTasks]);

    // Load task schema from selected task
    // Load task schema from selected task
    const loadTaskSchema = (taskId: number): void => {
        console.log("taskId", taskId);
        const selectedTask = userTasks.data.find(
            (task) => task.id_conf_task === taskId,
        );

        console.log("selectedtask", selectedTask);

        if (selectedTask && selectedTask.schema_json) {
            try {
                // Parse schema JSON string to object if it's a string
                let parsedSchema;
                if (typeof selectedTask.schema_json === "string") {
                    parsedSchema = JSON.parse(selectedTask.schema_json);
                } else {
                    parsedSchema = selectedTask.schema_json;
                }

                console.log("parsed", parsedSchema);
                setSchema(parsedSchema);
                console.log(`Task schema loaded: ${selectedTask.task_def_key}`);
            } catch (error) {
                console.error("Error parsing schema JSON:", error);
                alert(`Error loading form schema: Invalid JSON format`);
            }
        } else {
            alert(`No schema found for the selected task`);
        }
    };

    // Initialize BPMN modeler
    useEffect(() => {
        if (canvasRef.current && propertiesPanelRef.current && !modeler) {
            const newModeler = new BpmnModeler({
                container: canvasRef.current,
                propertiesPanel: {
                    parent: propertiesPanelRef.current,
                },
                additionalModules: [
                    BpmnPropertiesPanelModule,
                    BpmnPropertiesProviderModule,
                    TokenSimulationModule,
                    AddExporter,
                    CamundaPlatformPropertiesProviderModule,
                ],
                exporter: {
                    name: "bpmn-js-token-simulation",
                    version: "0.0.1",
                },
                moddleExtensions: {
                    camunda: camundaModdleDescriptor,
                },
            });

            setModeler(newModeler);

            // Load example diagram after modeler is initialized
            openDiagram(exampleBPMN, newModeler);

            // Cleanup on unmount
            return () => {
                newModeler.destroy();
            };
        }
    }, []); // Empty dependency array ensures this runs only once

    // Fetch user tasks on component mount
    useEffect(() => {
        fetchUserTasks();
    }, []);

    // Function to open BPMN diagram
    const openDiagram = async (
        xml: string,
        targetModeler: any = modeler,
    ): Promise<void> => {
        if (!targetModeler) {
            console.error("Modeler is not initialized.");
            return;
        }

        try {
            // Add XML validation/cleaning step
            if (!xml || typeof xml !== "string") {
                throw new Error(
                    "Invalid BPMN XML: XML content is empty or not a string",
                );
            }

            // Ensure XML has proper namespace declarations
            if (
                !xml.includes(
                    'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"',
                )
            ) {
                console.warn(
                    "XML is missing BPMN namespace, attempting to fix...",
                );
                xml = xml.replace(
                    /<bpmn:definitions/g,
                    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" ' +
                        'xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" ' +
                        'xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" ' +
                        'xmlns:di="http://www.omg.org/spec/DD/20100524/DI" ' +
                        'xmlns:camunda="http://camunda.org/schema/1.0/bpmn"',
                );
            }

            // Try importing the XML
            const { warnings } = await targetModeler.importXML(xml);

            if (warnings && warnings.length) {
                console.warn("Warnings during import:", warnings);
            }

            // Adjust the canvas view
            targetModeler.get("canvas").zoom("fit-viewport");
            // console.log("BPMN diagram loaded successfully");
        } catch (err: any) {
            console.error("Error importing BPMN XML:", err);

            // More specific error handling
            if (err.message.includes("businessObject.get is not a function")) {
                console.error("Detailed error analysis:", {
                    errorType: "businessObject.get error",
                    possibleCause:
                        "XML namespace issues or invalid BPMN structure",
                });

                alert(
                    "There was an issue with the BPMN XML format. This might be caused by missing namespaces or invalid structure.",
                );
            } else {
                // Generic error alert
                alert(`Error loading BPMN diagram: ${err.message}`);
            }
        }
    };

    // Function to download BPMN diagram
    const downloadDiagram = (): void => {
        if (!modeler) return;

        modeler.saveXML({ format: true }).then(({ xml }: { xml: string }) => {
            download(xml, fileName, "application/xml");
        });
    };

    // Function to deploy BPMN diagram to Camunda
    const deployDiagram = (): void => {
        if (!modeler) return;

        setIsLoading(true);

        modeler.saveXML({ format: true }).then(({ xml }: { xml: string }) => {
            const deploymentData = new FormData();
            deploymentData.append("deployment-name", "BPMN Diagram Deployment");
            deploymentData.append(
                "file",
                new Blob([xml], { type: "application/xml" }),
                "diagram.bpmn",
            );

            fetch(`${camundaApiUrl}/deployment/create`, {
                method: "POST",
                body: deploymentData,
                headers: {
                    Authorization: "Basic " + btoa(credentials),
                },
            })
                .then((response) => {
                    if (!response.ok) {
                        throw new Error(
                            `HTTP error! Status: ${response.status}`,
                        );
                    }
                    return response.json();
                })
                .then((data) => {
                    // console.log("Deployment successful:", data);
                    alert("BPMN diagram deployed successfully to Camunda!");

                    // Extract the process definition ID from the deployment result
                    if (
                        data.deployedProcessDefinitions &&
                        Object.keys(data.deployedProcessDefinitions).length > 0
                    ) {
                        const processDefId = Object.values(
                            data.deployedProcessDefinitions,
                        )[0].id;

                        // First refresh data
                        loadDeployments();
                        fetchDivisions();
                        fetchProcessesByDivision();

                        // Then load the newly deployed process into the canvas
                        setTimeout(() => {
                            loadDeployment(processDefId);
                        }, 500); // Small delay to ensure data is refreshed
                    } else {
                        // Just refresh if we can't get the process definition ID
                        loadDeployments();
                        fetchDivisions();
                        fetchProcessesByDivision();
                    }
                })
                .catch((error) => {
                    console.error("Error deploying BPMN diagram:", error);
                    alert(`Error deploying BPMN diagram: ${error.message}`);
                })
                .finally(() => {
                    setIsLoading(false);
                });
        });
    };

    // Function to load deployments from Camunda with improved grouping
    const loadDeployments = (): void => {
        setIsLoading(true);

        fetch(`${camundaApiUrl}/process-definition`, {
            method: "GET",
            headers: {
                Authorization: "Basic " + btoa(credentials),
            },
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`HTTP error! Status: ${response.status}`);
                }
                return response.json();
            })
            .then((data: ProcessDefinition[]) => {
                // Filter by selected division if applicable
                let filteredData = data;
                if (selectedDivision) {
                    filteredData = data.filter(
                        (deployment) =>
                            deployment.key.split(".")[0] === selectedDivision,
                    );
                }

                // Group deployments by process key and get latest version of each
                const processGroups: Record<string, ProcessDefinition> = {};

                filteredData.forEach((deployment) => {
                    // Use the full process key as identifier
                    const processKey = deployment.key;

                    if (
                        !processGroups[processKey] ||
                        deployment.version > processGroups[processKey].version
                    ) {
                        // Keep only the latest version of each process
                        processGroups[processKey] = deployment;
                    }
                });

                // Convert the grouped data to array
                const deployments = Object.values(processGroups);

                // Sort deployments by key for better organization
                deployments.sort((a, b) => a.key.localeCompare(b.key));

                setBpmnDeployments(deployments);
            })
            .catch((error) => {
                console.error("Error loading deployments:", error);
                alert(`Error loading deployments: ${error.message}`);
            })
            .finally(() => {
                setIsLoading(false);
            });
    };

    // Function to load a specific deployment and update the diagram
    const loadDeployment = async (
        processDefinitionId: string,
    ): Promise<void> => {
        setIsLoading(true);

        try {
            // Find the process in our state to mark it as selected
            let selectedProcessInfo: ProcessDefinition | null = null;
            Object.keys(processesByDivision).forEach((division) => {
                const foundProcess = processesByDivision[division].find(
                    (process) => process.id === processDefinitionId,
                );
                if (foundProcess) {
                    selectedProcessInfo = foundProcess;
                }
            });

            if (selectedProcessInfo) {
                setSelectedProcess(selectedProcessInfo);
            }

            // First get the deployment ID for this process definition
            const processResponse = await fetch(
                `${camundaApiUrl}/process-definition/${processDefinitionId}`,
                {
                    method: "GET",
                    headers: {
                        Authorization: "Basic " + btoa(credentials),
                    },
                },
            );

            if (!processResponse.ok) {
                throw new Error(
                    `HTTP error! Status: ${processResponse.status}`,
                );
            }

            const processData = await processResponse.json();
            const deploymentId = processData.deploymentId;

            if (!deploymentId) {
                throw new Error(
                    "No deployment ID found for this process definition",
                );
            }

            // Then fetch resources for this deployment
            const resourcesResponse = await fetch(
                `${camundaApiUrl}/deployment/${deploymentId}/resources`,
                {
                    method: "GET",
                    headers: {
                        Authorization: "Basic " + btoa(credentials),
                    },
                },
            );

            if (!resourcesResponse.ok) {
                throw new Error(
                    `HTTP error! Status: ${resourcesResponse.status}`,
                );
            }

            const resources: Resource[] = await resourcesResponse.json();
            const bpmnResource = resources.find((resource) =>
                resource.name.endsWith(".bpmn"),
            );

            if (!bpmnResource) {
                throw new Error(
                    "No BPMN resource found in the selected deployment",
                );
            }

            // Finally fetch the BPMN XML data
            const xmlResponse = await fetch(
                `${camundaApiUrl}/deployment/${deploymentId}/resources/${bpmnResource.id}/data`,
                {
                    method: "GET",
                    headers: {
                        Authorization: "Basic " + btoa(credentials),
                    },
                },
            );

            if (!xmlResponse.ok) {
                throw new Error(`HTTP error! Status: ${xmlResponse.status}`);
            }

            const xml = await xmlResponse.text();
            openDiagram(xml);
        } catch (error: any) {
            console.error("Error loading process:", error);
            alert(`Error loading process: ${error.message}`);
            setSelectedProcess(null);
        } finally {
            setIsLoading(false);
        }
    };

    // Function to fetch all divisions based on process keys
    const fetchDivisions = (): void => {
        setIsLoading(true);

        fetch(`${camundaApiUrl}/process-definition`, {
            method: "GET",
            headers: {
                Authorization: "Basic " + btoa(credentials),
            },
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`HTTP error! Status: ${response.status}`);
                }
                return response.json();
            })
            .then((data: ProcessDefinition[]) => {
                // Extract divisions (part before dot in process key)
                const uniqueDivisions = [
                    ...new Set(data.map((item) => item.key.split(".")[0])),
                ];

                // Sort divisions alphabetically
                setDivisions(uniqueDivisions.sort());

                // Initialize the processes by division
                fetchProcessesByDivision();
            })
            .catch((error) => {
                console.error("Error fetching divisions:", error);
                alert(`Error fetching divisions: ${error.message}`);
            })
            .finally(() => {
                setIsLoading(false);
            });
    };

    const fetchProcessesByDivision = (): void => {
        setIsLoading(true);

        fetch(`${camundaApiUrl}/process-definition`, {
            method: "GET",
            headers: {
                Authorization: "Basic " + btoa(credentials),
            },
        })
            .then((response) => {
                if (!response.ok) {
                    throw new Error(`HTTP error! Status: ${response.status}`);
                }
                return response.json();
            })
            .then((data: ProcessDefinition[]) => {
                // First group processes by division
                const allProcessesByDivision: Record<
                    string,
                    Record<string, ProcessDefinition>
                > = {};

                // Sort data by version to ensure latest versions come last
                data.sort((a, b) => a.version - b.version);

                data.forEach((process) => {
                    const division = process.key.split(".")[0];

                    if (!allProcessesByDivision[division]) {
                        allProcessesByDivision[division] = {};
                    }

                    // Store only the latest version of each process key
                    // Use process key as the identifier (without the version)
                    allProcessesByDivision[division][process.key] = process;
                });

                // Convert the nested objects to arrays for each division
                const organizedProcesses: ProcessesByDivisionState = {};
                Object.keys(allProcessesByDivision).forEach((division) => {
                    organizedProcesses[division] = Object.values(
                        allProcessesByDivision[division],
                    );

                    // Sort processes alphabetically by name or key
                    organizedProcesses[division].sort((a, b) => {
                        const aName = a.name || a.key;
                        const bName = b.name || b.key;
                        return aName.localeCompare(bName);
                    });
                });

                setProcessesByDivision(organizedProcesses);
            })
            .catch((error) => {
                console.error("Error fetching processes by division:", error);
                alert(`Error fetching processes: ${error.message}`);
            })
            .finally(() => {
                setIsLoading(false);
            });
    };

    // Function to refresh all data
    const refreshData = (): void => {
        loadDeployments();
        fetchDivisions();
        fetchProcessesByDivision();
        fetchUserTasks();
    };

    // Function to toggle division expansion
    const toggleDivisionExpansion = (division: string): void => {
        setExpandedDivisions((prev) => ({
            ...prev,
            [division]: !prev[division],
        }));
    };

    // Function to toggle division selection
    const toggleDivision = (division: string): void => {
        setSelectedDivision((prevDivision) =>
            prevDivision === division ? null : division,
        );
        // Reload deployments with the new filter
        loadDeployments();
    };

    // File handling functions
    const handleFileSelect = (
        event: React.ChangeEvent<HTMLInputElement>,
    ): void => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e: ProgressEvent<FileReader>) => {
            const contents = e.target?.result as string;
            if (contents) {
                openDiagram(contents);
            }
        };
        reader.readAsText(file);
    };

    // Key event handlers
    useEffect(() => {
        const handleKeyDown = (event: KeyboardEvent): void => {
            if (event.code === "KeyS" && (event.metaKey || event.ctrlKey)) {
                event.preventDefault();
                downloadDiagram();
            }
        };

        window.addEventListener("keydown", handleKeyDown);
        return () => {
            window.removeEventListener("keydown", handleKeyDown);
        };
    }, [modeler]);

    // Toggle functions for panels
    const togglePropertiesPanel = (): void => {
        setShowProperties(!showProperties);
    };

    const toggleDivisionsPanel = (): void => {
        setShowDivisions(!showDivisions);
    };

    // Filter divisions based on search term
    const filteredDivisions = divisions.filter((division) =>
        division.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    // Extract the task name from task_def_key (part after the last dot)
    const getTaskName = (taskDefKey: string): string => {
        const parts = taskDefKey.split(".");
        return parts[parts.length - 1] || taskDefKey;
    };

    

    return (
        <Container fluid className="p-4 bg-light">
            <div className="text-center mb-5">
                <h1 className="display-5 fw-bold text-primary">
                    Process & Form Builder
                </h1>
                <p className="lead text-muted">
                    Design, build, and deploy BPMN processes and forms
                    seamlessly
                </p>
            </div>

            {/* BPMN Modeler Section (Top) */}
            <Card className="mb-4 border-0 shadow-sm">
                <Card.Header className="bg-gradient-primary text-white d-flex justify-content-between align-items-center p-3">
                    <div className="d-flex align-items-center">
                        <h4 className="mb-0 me-2 text-black">
                            BPMN Process Modeler
                        </h4>
                        <Badge bg="light" text="dark" pill className="px-3">
                            Canvas
                        </Badge>
                        {selectedProcess && (
                            <Badge bg="info" text="white" className="ms-2 px-3">
                                {selectedProcess.name || selectedProcess.key}
                            </Badge>
                        )}
                    </div>

                    {/* Main BPMN Controls - Moved to header */}
                    <div>
                        <input
                            type="file"
                            id="file-input"
                            accept=".bpmn"
                            onChange={handleFileSelect}
                            style={{ display: "none" }}
                        />
                        <Button
                            variant="light"
                            size="sm"
                            onClick={() =>
                                document.getElementById("file-input").click()
                            }
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaUpload className="me-1" /> Open
                        </Button>
                        <Button
                            variant="light"
                            size="sm"
                            onClick={downloadDiagram}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaDownload className="me-1" /> Download
                        </Button>
                        <Button
                            variant="light"
                            size="sm"
                            onClick={deployDiagram}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            {isLoading ? (
                                <>
                                    <Spinner
                                        animation="border"
                                        size="sm"
                                        className="me-1"
                                    />
                                    Deploying...
                                </>
                            ) : (
                                <>
                                    <FaCloudUploadAlt className="me-1" /> Deploy
                                </>
                            )}
                        </Button>
                        <Button
                            variant="light"
                            size="sm"
                            onClick={refreshData}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaSync
                                className={`me-1 ${isLoading ? "fa-spin" : ""}`}
                            />
                            {isLoading ? "Refreshing..." : "Refresh"}
                        </Button>
                        <Button
                            variant="light"
                            size="sm"
                            onClick={toggleDivisionsPanel}
                            className="me-2 rounded-pill"
                            title="Toggle Divisions Panel"
                            disabled={isLoading}
                        >
                            <FaColumns className="me-1" />{" "}
                            {showDivisions
                                ? "Hide Divisions"
                                : "Show Divisions"}
                        </Button>
                        <Button
                            variant="light"
                            size="sm"
                            onClick={togglePropertiesPanel}
                            className="rounded-pill"
                            title="Toggle Properties Panel"
                            disabled={isLoading}
                        >
                            {showProperties ? (
                                <>
                                    <FaEyeSlash className="me-1" /> Hide
                                    Properties
                                </>
                            ) : (
                                <>
                                    <FaEye className="me-1" /> Show Properties
                                </>
                            )}
                        </Button>
                    </div>
                </Card.Header>
                <Card.Body className="p-0">
                    <div
                        className="bpmn-container position-relative"
                        style={{ height: "550px", backgroundColor: "#fcfcfc" }}
                    >
                        {/* Loading Overlay */}
                        {isLoading && (
                            <div
                                style={{
                                    position: "absolute",
                                    top: 0,
                                    left: 0,
                                    right: 0,
                                    bottom: 0,
                                    backgroundColor: "rgba(255, 255, 255, 0.7)",
                                    zIndex: 1000,
                                    display: "flex",
                                    justifyContent: "center",
                                    alignItems: "center",
                                }}
                            >
                                <div className="text-center">
                                    <Spinner
                                        animation="border"
                                        variant="primary"
                                    />
                                    <p className="mt-2">Loading...</p>
                                </div>
                            </div>
                        )}

                        {/* BPMN Editor Layout */}
                        <div
                            style={{
                                display: "flex",
                                height: "100%",
                                position: "relative",
                            }}
                        >
                            {/* Collapsible Divisions Panel (Left) */}
                            {showDivisions && (
                                <div
                                    ref={divisionsListRef}
                                    style={{
                                        width: "250px",
                                        borderRight: "1px solid #e9ecef",
                                        padding: "15px",
                                        overflowY: "auto",
                                        position: "absolute",
                                        left: 0,
                                        top: 0,
                                        bottom: 0,
                                        backgroundColor: "white",
                                        zIndex: 10,
                                        boxShadow:
                                            "2px 0 10px rgba(0,0,0,0.05)",
                                    }}
                                >
                                    <div className="d-flex justify-content-between align-items-center mb-3">
                                        <h6 className="mb-0 text-primary">
                                            Divisions
                                        </h6>
                                        <Button
                                            variant="link"
                                            size="sm"
                                            className="p-0 text-muted"
                                            onClick={toggleDivisionsPanel}
                                        >
                                            <FaTimes />
                                        </Button>
                                    </div>
                                    <div className="input-group mb-3">
                                        <input
                                            type="text"
                                            className="form-control form-control-sm"
                                            placeholder="Search divisions..."
                                            value={searchTerm}
                                            onChange={(e) =>
                                                setSearchTerm(e.target.value)
                                            }
                                        />
                                    </div>
                                    <div className="d-grid gap-2">
                                        {filteredDivisions.map((division) => (
                                            <div
                                                key={division}
                                                className="mb-2"
                                            >
                                                <div className="d-flex justify-content-between align-items-center mb-1">
                                                    <Button
                                                        variant={
                                                            selectedDivision ===
                                                            division
                                                                ? "primary"
                                                                : "outline-secondary"
                                                        }
                                                        size="sm"
                                                        onClick={() =>
                                                            toggleDivision(
                                                                division,
                                                            )
                                                        }
                                                        className="text-start rounded-pill flex-grow-1 me-1"
                                                        style={{
                                                            minWidth: "150px",
                                                        }} // Tambahkan lebar minimum untuk konsistensi
                                                    >
                                                        {division}
                                                        {selectedDivision ===
                                                            division && (
                                                            <Badge
                                                                bg="light"
                                                                text="dark"
                                                                pill
                                                                className="float-end"
                                                            >
                                                                Active
                                                            </Badge>
                                                        )}
                                                    </Button>
                                                    <Button
                                                        variant="light"
                                                        size="sm"
                                                        className="p-1 rounded-circle"
                                                        onClick={() =>
                                                            toggleDivisionExpansion(
                                                                division,
                                                            )
                                                        }
                                                        style={{
                                                            width: "30px",
                                                            height: "30px",
                                                        }} // Ukuran konsisten untuk tombol ikon
                                                    >
                                                        {expandedDivisions[
                                                            division
                                                        ] ? (
                                                            <FaChevronDown
                                                                size={12}
                                                            />
                                                        ) : (
                                                            <FaChevronRight
                                                                size={12}
                                                            />
                                                        )}
                                                    </Button>
                                                </div>

                                                {/* Collapsed Process List */}
                                                <Collapse
                                                    in={
                                                        expandedDivisions[
                                                            division
                                                        ]
                                                    }
                                                >
                                                    <div className="ms-3 mt-2">
                                                        {processesByDivision[
                                                            division
                                                        ] &&
                                                        processesByDivision[
                                                            division
                                                        ].length > 0 ? (
                                                            processesByDivision[
                                                                division
                                                            ].map((process) => (
                                                                <Button
                                                                    key={
                                                                        process.id
                                                                    }
                                                                    variant={
                                                                        selectedProcess &&
                                                                        selectedProcess.id ===
                                                                            process.id
                                                                            ? "info"
                                                                            : "outline-info"
                                                                    }
                                                                    size="sm"
                                                                    className="text-start w-100 mb-1 rounded-pill"
                                                                    onClick={() =>
                                                                        loadDeployment(
                                                                            process.id,
                                                                        )
                                                                    }
                                                                    style={{
                                                                        padding:
                                                                            "0.25rem 0.5rem",
                                                                    }} // Padding yang sesuai untuk tombol proses
                                                                >
                                                                    <div className="d-flex justify-content-between align-items-center">
                                                                        <small
                                                                            className="text-truncate"
                                                                            style={{
                                                                                maxWidth:
                                                                                    "160px",
                                                                            }}
                                                                        >
                                                                            {process.name ||
                                                                                process.key
                                                                                    .split(
                                                                                        ".",
                                                                                    )
                                                                                    .slice(
                                                                                        1,
                                                                                    )
                                                                                    .join(
                                                                                        ".",
                                                                                    )}
                                                                        </small>
                                                                        <Badge
                                                                            bg="secondary"
                                                                            pill
                                                                            className="ms-1"
                                                                        >
                                                                            v
                                                                            {
                                                                                process.version
                                                                            }
                                                                        </Badge>
                                                                    </div>
                                                                </Button>
                                                            ))
                                                        ) : (
                                                            <div className="text-muted small py-2 px-3 bg-light rounded">
                                                                No processes
                                                                found
                                                            </div>
                                                        )}
                                                    </div>
                                                </Collapse>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            )}

                            {/* BPMN Canvas (Center) */}
                            <div
                                ref={canvasRef}
                                style={{
                                    flex: "1",
                                    height: "100%",
                                    marginLeft: showDivisions ? "250px" : "0",
                                    marginRight: showProperties ? "300px" : "0",
                                    transition: "margin 0.3s ease",
                                }}
                            ></div>

                            {/* Properties Panel (Right) - Always rendered but visibility controlled */}
                            <div
                                ref={propertiesPanelRef}
                                style={{
                                    width: "300px",
                                    borderLeft: "1px solid #e9ecef",
                                    position: "absolute",
                                    right: 0,
                                    top: 0,
                                    bottom: 0,
                                    backgroundColor: "white",
                                    zIndex: 10,
                                    overflowY: "auto",
                                    boxShadow: "-2px 0 10px rgba(0,0,0,0.05)",
                                    display: showProperties ? "block" : "none",
                                }}
                            >
                                <div className="d-flex justify-content-between align-items-center p-3 border-bottom">
                                    <h6 className="mb-0 text-primary">
                                        Element Properties
                                    </h6>
                                    <Button
                                        variant="link"
                                        size="sm"
                                        className="p-0 text-muted"
                                        onClick={togglePropertiesPanel}
                                    >
                                        <FaTimes />
                                    </Button>
                                </div>
                                {/* Properties panel content will be automatically populated by BPMN.js */}
                            </div>
                        </div>
                    </div>
                </Card.Body>
            </Card>

            {/* Form Builder Section (Bottom) */}
            <Card className="border-0 shadow-sm">
                <Card.Header className="bg-gradient-success text-white d-flex justify-content-between align-items-center p-3">
                    <div className="d-flex align-items-center">
                        <h4 className="mb-0 me-2 text-black">Form Builder</h4>
                        <Badge bg="light" text="dark" pill className="px-3">
                            Designer
                        </Badge>
                    </div>
                    <Dropdown>
                        <Dropdown.Toggle
                            variant="light"
                            size="sm"
                            className="rounded-pill"
                        >
                            Choose User Task
                        </Dropdown.Toggle>
                        <Dropdown.Menu className="shadow-sm border-0">
                            {/* {console.log("filteredUserTasks:", filteredUserTasks)} */}
                            {filteredUserTasks.length > 0 ? (
                                filteredUserTasks.map((task) => (
                                    <Dropdown.Item
                                        key={task.id_conf_task}
                                        onClick={() =>
                                            loadTaskSchema(task.id_conf_task)
                                        }
                                    >
                                        {getTaskName(task.task_def_key)}
                                    </Dropdown.Item>
                                ))
                            ) : (
                                <Dropdown.Item disabled>
                                    No tasks available for this division
                                </Dropdown.Item>
                            )}
                        </Dropdown.Menu>
                    </Dropdown>
                </Card.Header>
                <Card.Body className="p-3 bg-white">
                    {/* Form Builder & Preview */}
                    <Row>
                        <Col lg={8}>
                            <Card className="mb-3 border-0 shadow-sm h-100">
                                <Card.Header className="bg-light border-0">
                                    <div className="d-flex justify-content-between align-items-center">
                                        <h5 className="mb-0 text-primary">
                                            Form Builder
                                        </h5>
                                        <Badge
                                            bg="primary"
                                            pill
                                            className="px-3"
                                        >
                                            Drag & Drop
                                        </Badge>
                                    </div>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    <div className="p-3 border-bottom">
                                        <div className="alert alert-info mb-0">
                                            <small>
                                                Drag components from the left
                                                panel to design your form
                                            </small>
                                        </div>
                                    </div>
                                    <div className="p-3">
                                        <div id="form-builder-container">
                                            <FormBuilder
                                                initialForm={schema}
                                                onChange={onFormChange}
                                            />
                                        </div>
                                    </div>
                                </Card.Body>
                            </Card>
                        </Col>

                        <Col lg={4}>
                            <Card className="mb-3 border-0 shadow-sm">
                                <Card.Header className="bg-light border-0">
                                    <div className="d-flex justify-content-between align-items-center">
                                        <h5 className="mb-0 text-primary">
                                            Form Preview
                                        </h5>
                                        <Badge
                                            bg="success"
                                            pill
                                            className="px-3"
                                        >
                                            Live
                                        </Badge>
                                    </div>
                                </Card.Header>
                                <Card.Body className="p-4 bg-white">
                                    <Form form={schema} />
                                </Card.Body>
                            </Card>

                            <Card className="border-0 shadow-sm">
                                <Card.Header className="bg-light border-0">
                                    <div className="d-flex justify-content-between align-items-center">
                                        <h5 className="mb-0 text-primary">
                                            Form JSON
                                        </h5>
                                        <Badge
                                            bg="secondary"
                                            pill
                                            className="px-3"
                                        >
                                            Code
                                        </Badge>
                                    </div>
                                </Card.Header>
                                <Card.Body className="p-3 bg-light">
                                    <ReactJson
                                        src={schema}
                                        name={null}
                                        collapsed={true}
                                        theme="monokai"
                                        style={{
                                            borderRadius: "4px",
                                            padding: "10px",
                                        }}
                                    />
                                </Card.Body>
                            </Card>
                        </Col>
                    </Row>
                </Card.Body>
                <Card.Footer className="bg-white text-center border-0 py-3">
                    <small className="text-muted">
                        Built with 💙 using React, Bootstrap, Formio, and
                        BPMN.js
                    </small>
                </Card.Footer>
            </Card>
        </Container>
    );
};

export default Builder;
