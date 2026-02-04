import React, { useState, useRef, useEffect } from "react";
import {
    Card,
    Button,
    Badge,
    Spinner,
    Modal,
    Form,
    OverlayTrigger,
    Tooltip,
    Alert,
} from "react-bootstrap";
import {
    FaUpload,
    FaDownload,
    FaCloudUploadAlt,
    FaSync,
    FaColumns,
    FaEye,
    FaEyeSlash,
    FaTimes,
    FaPlus,
    FaQuestionCircle,
    FaInfoCircle,
    FaFolder,
    FaFolderOpen,
    FaProjectDiagram,
} from "react-icons/fa";

import {
    ProcessDefinition,
    ExpandedDivisionsState,
    ProcessesByDivisionState,
    MainModellerProps,
} from "../utils/typesModeler";
import { BpmnModelerUtils } from "../utils/utilsModeler";

const MODELER_CONFIG = {
    camundaApiUrl: "https://mirorim.ddns.net:6789/api/engine-rest",
    tasksApiUrl:
        "https://mirorim.ddns.net:5003/api/list?database=db_configure&table=db_conf_task",
    credentials: "demo:demo",
    fileName: "diagram.bpmn",
};

// Default empty BPMN template
const EMPTY_BPMN = `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" 
                  xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" 
                  xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" 
                  xmlns:di="http://www.omg.org/spec/DD/20100524/DI" 
                  xmlns:camunda="http://camunda.org/schema/1.0/bpmn" 
                  id="Definitions_1" 
                  targetNamespace="http://bpmn.io/schema/bpmn">
  <bpmn:process id="Process_1" isExecutable="true">
    <bpmn:startEvent id="StartEvent_1" name="Start">
      <bpmn:outgoing>Flow_1</bpmn:outgoing>
    </bpmn:startEvent>
    <bpmn:endEvent id="EndEvent_1" name="End">
      <bpmn:incoming>Flow_1</bpmn:incoming>
    </bpmn:endEvent>
    <bpmn:sequenceFlow id="Flow_1" sourceRef="StartEvent_1" targetRef="EndEvent_1" />
  </bpmn:process>
  <bpmndi:BPMNDiagram id="BPMNDiagram_1">
    <bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Process_1">
      <bpmndi:BPMNShape id="_BPMNShape_StartEvent_1" bpmnElement="StartEvent_1">
        <dc:Bounds x="152" y="102" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="158" y="145" width="24" height="14" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNShape id="EndEvent_1_di" bpmnElement="EndEvent_1">
        <dc:Bounds x="292" y="102" width="36" height="36" />
        <bpmndi:BPMNLabel>
          <dc:Bounds x="300" y="145" width="20" height="14" />
        </bpmndi:BPMNLabel>
      </bpmndi:BPMNShape>
      <bpmndi:BPMNEdge id="Flow_1_di" bpmnElement="Flow_1">
        <di:waypoint x="188" y="120" />
        <di:waypoint x="292" y="120" />
      </bpmndi:BPMNEdge>
    </bpmndi:BPMNPlane>
  </bpmndi:BPMNDiagram>
</bpmn:definitions>`;

const MainModeller: React.FC<MainModellerProps> = ({
    onProcessSelect,
    refreshFormBuilder,
}) => {
    const canvasRef = useRef<HTMLDivElement>(null);
    const propertiesPanelRef = useRef<HTMLDivElement>(null);
    const divisionsListRef = useRef<HTMLDivElement>(null);

    const [modeler, setModeler] = useState<any>(null);
    const [divisions, setDivisions] = useState<string[]>([]);
    const [selectedDivision, setSelectedDivision] = useState<string | null>(
        null,
    );
    const [processesByDivision, setProcessesByDivision] =
        useState<ProcessesByDivisionState>({});
    const [isLoading, setIsLoading] = useState<boolean>(false);
    const [showDivisions, setShowDivisions] = useState<boolean>(true);
    const [showProperties, setShowProperties] = useState<boolean>(false);
    const [searchTerm, setSearchTerm] = useState<string>("");
    const [selectedProcess, setSelectedProcess] =
        useState<ProcessDefinition | null>(null);
    const [showNewProcessModal, setShowNewProcessModal] =
        useState<boolean>(false);
    const [showWelcomeGuide, setShowWelcomeGuide] = useState<boolean>(true);
    const [newProcessData, setNewProcessData] = useState({
        division: "",
        processName: "",
        processId: "",
    });
    const [deployMessage, setDeployMessage] = useState<{
        type: string;
        text: string;
    } | null>(null);
    const [showTooltips, setShowTooltips] = useState<boolean>(false);

    const modelerUtils = new BpmnModelerUtils(MODELER_CONFIG);

    // Check local storage for first-time user
    useEffect(() => {
        const hasVisitedBefore = localStorage.getItem("bpmnModelerVisited");
        if (hasVisitedBefore) {
            setShowWelcomeGuide(false);
        } else {
            localStorage.setItem("bpmnModelerVisited", "true");
        }
    }, []);

    useEffect(() => {
        if (canvasRef.current && propertiesPanelRef.current) {
            const newModeler = modelerUtils.initializeModeler(
                canvasRef,
                propertiesPanelRef,
            );
            setModeler(newModeler);

            // Initialize with empty diagram
            modelerUtils.openDiagram(newModeler, EMPTY_BPMN);

            return () => {
                newModeler.destroy();
            };
        }
    }, []);

    useEffect(() => {
        refreshData();
    }, [selectedDivision]);

    const fetchData = async () => {
        setIsLoading(true);

        try {
            // Fetch divisions
            const fetchedDivisions = await modelerUtils.fetchDivisions();
            setDivisions(fetchedDivisions);

            // Fetch deployments
            const deployments =
                await modelerUtils.fetchDeployments(selectedDivision);

            // Group processes by division
            const processGroups: ProcessesByDivisionState = {};
            deployments.forEach((process) => {
                const division = process.key.split(".")[0];
                if (!processGroups[division]) {
                    processGroups[division] = [];
                }
                processGroups[division].push(process);
            });

            setProcessesByDivision(processGroups);
        } catch (error) {
            console.error("Error fetching data:", error);
            showNotification(
                "error",
                "Failed to load divisions and processes. Please check your connection.",
            );
        } finally {
            setIsLoading(false);
        }
    };

    const handleDivisionSelect = (division: string): void => {
        setSelectedDivision((prevDivision) =>
            prevDivision === division ? null : division,
        );
        setSelectedProcess(null);
    };

    const toggleDivisionsPanel = () => {
        setShowDivisions(!showDivisions);
    };

    const togglePropertiesPanel = () => {
        setShowProperties(!showProperties);
    };

    const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file && modeler) {
            const reader = new FileReader();
            reader.onload = async (event) => {
                const xml = event.target?.result as string;
                try {
                    await modelerUtils.openDiagram(modeler, xml);
                    showNotification(
                        "success",
                        `File "${file.name}" opened successfully`,
                    );
                } catch (error) {
                    console.error("Error opening diagram:", error);
                    showNotification(
                        "error",
                        "Error opening BPMN file. It may be invalid or corrupted.",
                    );
                }
            };
            reader.readAsText(file);
        }
    };

    const downloadDiagram = () => {
        if (modeler) {
            modelerUtils.downloadDiagram(modeler);
            showNotification("success", "Diagram downloaded successfully");
        }
    };

    const createNewProcess = () => {
        setShowNewProcessModal(true);
        // Reset form
        setNewProcessData({
            division: divisions[0] || "",
            processName: "",
            processId: "",
        });
    };

    const showNotification = (
        type: "success" | "error" | "warning" | "info",
        message: string,
    ) => {
        setDeployMessage({
            type: type === "error" ? "danger" : type,
            text: message,
        });

        // Auto-clear notification after 5 seconds
        setTimeout(() => {
            setDeployMessage(null);
        }, 5000);
    };

    const handleNewProcessSubmit = async () => {
        if (
            !modeler ||
            !newProcessData.division ||
            !newProcessData.processName
        ) {
            showNotification("warning", "Please fill all required fields");
            return;
        }

        setIsLoading(true);
        setShowNewProcessModal(false);

        try {
            // First, create a new BPMN diagram with proper process ID
            let processId =
                newProcessData.processId ||
                `${newProcessData.division}.${newProcessData.processName.toLowerCase().replace(/\s+/g, "-")}`;

            // Update the BPMN XML with new ID and name
            const moddle = modeler.get("moddle");
            const modeling = modeler.get("modeling");
            const elementRegistry = modeler.get("elementRegistry");
            const rootElement = elementRegistry.get("Process_1");

            if (rootElement) {
                modeling.updateProperties(rootElement, {
                    id: processId,
                    name: newProcessData.processName,
                });
            }

            // Deploy the updated diagram
            await deployDiagram();

            // Refresh the divisions and processes
            await refreshDataFull();

            showNotification(
                "success",
                `New process "${newProcessData.processName}" created successfully`,
            );
        } catch (error) {
            console.error("Error creating new process:", error);
            showNotification(
                "error",
                "Failed to create new process: " +
                    (error instanceof Error ? error.message : "Unknown error"),
            );
        } finally {
            setIsLoading(false);
        }
    };

    const deployDiagram = async () => {
        if (modeler) {
            setIsLoading(true);
            setDeployMessage(null);

            try {
                const result = await modelerUtils.deployDiagram(modeler);
                console.log("Deployment result:", result);

                // Show success message
                showNotification("success", "Process deployed successfully!");

                // Refresh data after deployment
                await refreshDataFull();

                return result;
            } catch (error) {
                console.error("Deployment error:", error);
                showNotification(
                    "error",
                    "Deployment failed: " +
                        (error instanceof Error
                            ? error.message
                            : "Unknown error"),
                );
                throw error;
            } finally {
                setIsLoading(false);
            }
        }
    };

    // Regular refresh - just the current view
    const refreshData = async () => {
        setIsLoading(true);
        try {
            await fetchData();
        } catch (error) {
            console.error("Error refreshing data:", error);
            showNotification("error", "Failed to refresh data");
        } finally {
            setIsLoading(false);
        }
    };

    // Full refresh - updates everything including form builder
    const refreshDataFull = async () => {
        setIsLoading(true);
        try {
            await fetchData();

            // Refresh form builder if available
            if (
                refreshFormBuilder &&
                typeof refreshFormBuilder === "function"
            ) {
                refreshFormBuilder();
            }

            // If a process is selected, reload it to see changes
            if (selectedProcess) {
                await loadDeployment(selectedProcess.id);
            }

            showNotification(
                "success",
                "All components refreshed successfully",
            );
        } catch (error) {
            console.error("Error during full refresh:", error);
            showNotification("error", "Error during full page refresh");
        } finally {
            setIsLoading(false);
        }
    };

    const loadDeployment = async (processId: string) => {
        setIsLoading(true);
        try {
            const process = Object.values(processesByDivision)
                .flat()
                .find((p) => p.id === processId);

            if (process) {
                setSelectedProcess(process);
                onProcessSelect?.(processId); // Send to Form Builder

                // Fetch XML BPMN
                const response = await fetch(
                    `${MODELER_CONFIG.camundaApiUrl}/process-definition/${processId}/xml`,
                    {
                        headers: {
                            Authorization:
                                "Basic " + btoa(MODELER_CONFIG.credentials),
                        },
                    },
                );

                if (!response.ok)
                    throw new Error("Failed to fetch process definition XML");

                const data = await response.json();
                if (modeler) {
                    await modelerUtils.openDiagram(modeler, data.bpmn20Xml);
                    showNotification(
                        "success",
                        `Process "${process.name || process.key}" loaded successfully`,
                    );
                }
            }
        } catch (error) {
            console.error("Error loading deployment:", error);
            showNotification(
                "error",
                "Failed to load process. Please try again.",
            );
        } finally {
            setIsLoading(false);
        }
    };

    const filteredDivisions = divisions.filter((division) =>
        division.toLowerCase().includes(searchTerm.toLowerCase()),
    );

    const renderTooltip = (text: string) => (props: any) => (
        <Tooltip id={`tooltip-${text.replace(/\s+/g, "-")}`} {...props}>
            {text}
        </Tooltip>
    );

    return (
        <Card className="mb-4 border-0 shadow-sm">
            <Card.Header className="bg-gradient-primary text-black d-flex justify-content-between align-items-center p-3">
                <div className="d-flex align-items-center">
                    <h4 className="mb-0 me-2">BPMN Process Modeler</h4>
                    <Badge bg="light" text="dark" pill className="px-3">
                        Canvas
                    </Badge>
                    {selectedProcess && (
                        <Badge bg="info" text="white" className="ms-2 px-3">
                            {selectedProcess.name || selectedProcess.key}
                        </Badge>
                    )}
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip("Toggle tooltips on/off")}
                        show={showTooltips}
                    >
                        <Button
                            variant="link"
                            size="sm"
                            className="ms-2 text-dark"
                            onClick={() => setShowTooltips(!showTooltips)}
                        >
                            <FaQuestionCircle />
                        </Button>
                    </OverlayTrigger>
                </div>

                <div>
                    <input
                        type="file"
                        id="file-input"
                        accept=".bpmn"
                        onChange={handleFileSelect}
                        style={{ display: "none" }}
                    />
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip("Create a new process")}
                        show={showTooltips}
                    >
                        <Button
                            variant="success"
                            size="sm"
                            onClick={createNewProcess}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaPlus className="me-1" /> New Process
                        </Button>
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip(
                            "Open a BPMN file from your computer",
                        )}
                        show={showTooltips}
                    >
                        <Button
                            variant="light"
                            size="sm"
                            onClick={() =>
                                document.getElementById("file-input")?.click()
                            }
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaUpload className="me-1" /> Open
                        </Button>
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip(
                            "Download the current diagram to your computer",
                        )}
                        show={showTooltips}
                    >
                        <Button
                            variant="light"
                            size="sm"
                            onClick={downloadDiagram}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaDownload className="me-1" /> Download
                        </Button>
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip(
                            "Deploy the current process to the server",
                        )}
                        show={showTooltips}
                    >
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
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip(
                            "Refresh all data including processes and forms",
                        )}
                        show={showTooltips}
                    >
                        <Button
                            variant="light"
                            size="sm"
                            onClick={refreshDataFull}
                            className="me-2 rounded-pill"
                            disabled={isLoading}
                        >
                            <FaSync
                                className={`me-1 ${isLoading ? "fa-spin" : ""}`}
                            />
                            {isLoading ? "Refreshing..." : "Refresh All"}
                        </Button>
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip("Toggle divisions panel")}
                        show={showTooltips}
                    >
                        <Button
                            variant="light"
                            size="sm"
                            onClick={toggleDivisionsPanel}
                            className="me-2 rounded-pill"
                            title="Toggle Divisions Panel"
                            disabled={isLoading}
                        >
                            <FaColumns className="me-1" />
                            {showDivisions
                                ? "Hide Divisions"
                                : "Show Divisions"}
                        </Button>
                    </OverlayTrigger>
                    <OverlayTrigger
                        placement="bottom"
                        overlay={renderTooltip("Toggle properties panel")}
                        show={showTooltips}
                    >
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
                    </OverlayTrigger>
                </div>
            </Card.Header>
            <Card.Body className="p-0">
                {deployMessage && (
                    <Alert
                        variant={deployMessage.type}
                        dismissible
                        className="m-2"
                        onClose={() => setDeployMessage(null)}
                    >
                        <div className="d-flex align-items-center">
                            {deployMessage.type === "success" && (
                                <FaInfoCircle className="me-2" />
                            )}
                            {deployMessage.type === "danger" && (
                                <FaTimes className="me-2" />
                            )}
                            {deployMessage.type === "warning" && (
                                <FaInfoCircle className="me-2" />
                            )}
                            {deployMessage.type === "info" && (
                                <FaInfoCircle className="me-2" />
                            )}
                            {deployMessage.text}
                        </div>
                    </Alert>
                )}

                {/* Welcome guide for first-time users */}
                {showWelcomeGuide && (
                    <Alert
                        variant="info"
                        className="m-2"
                        onClose={() => setShowWelcomeGuide(false)}
                        dismissible
                    >
                        <Alert.Heading>
                            Welcome to the BPMN Process Modeler!
                        </Alert.Heading>
                        <p>
                            This tool helps you design and manage business
                            processes. Here's how to get started:
                        </p>
                        <ol>
                            <li>
                                <strong>Create a new process</strong> - Click
                                the "New Process" button to start a new BPMN
                                diagram
                            </li>
                            <li>
                                <strong>Design your process</strong> - Use the
                                palette on the left side of the canvas to add
                                elements
                            </li>
                            <li>
                                <strong>Configure elements</strong> - Select any
                                element and use the properties panel to
                                configure it
                            </li>
                            <li>
                                <strong>Deploy your process</strong> - Click
                                "Deploy" to save your process to the server
                            </li>
                            <li>
                                <strong>Build forms</strong> - After deployment,
                                select user tasks to build their forms
                            </li>
                        </ol>
                        <p className="mb-0">
                            Hover over buttons to see tooltips explaining what
                            they do. You can toggle tooltips off using the{" "}
                            <FaQuestionCircle /> button.
                        </p>
                    </Alert>
                )}

                <div
                    className="bpmn-container position-relative"
                    style={{ height: "550px", backgroundColor: "#fcfcfc" }}
                >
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
                                <Spinner animation="border" variant="primary" />
                                <p className="mt-2">Loading...</p>
                            </div>
                        </div>
                    )}

                    <div
                        style={{
                            display: "flex",
                            height: "100%",
                            position: "relative",
                        }}
                    >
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
                                    boxShadow: "2px 0 10px rgba(0,0,0,0.05)",
                                }}
                            >
                                <div className="d-flex justify-content-between align-items-center mb-3">
                                    <h6 className="mb-0 text-primary">
                                        Process Divisions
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

                                {filteredDivisions.length === 0 ? (
                                    <div className="text-center p-3 bg-light rounded">
                                        <FaFolder
                                            className="mb-2"
                                            style={{
                                                fontSize: "2rem",
                                                opacity: 0.5,
                                            }}
                                        />
                                        <p className="text-muted mb-0">
                                            No divisions found
                                        </p>
                                    </div>
                                ) : (
                                    <div className="d-grid gap-2">
                                        {filteredDivisions.map((division) => (
                                            <div
                                                key={division}
                                                className="mb-2"
                                            >
                                                <Button
                                                    variant={
                                                        selectedDivision ===
                                                        division
                                                            ? "primary"
                                                            : "outline-secondary"
                                                    }
                                                    size="sm"
                                                    onClick={() =>
                                                        handleDivisionSelect(
                                                            division,
                                                        )
                                                    }
                                                    className="text-start rounded w-100 d-flex align-items-center"
                                                >
                                                    {selectedDivision ===
                                                    division ? (
                                                        <FaFolderOpen className="me-2" />
                                                    ) : (
                                                        <FaFolder className="me-2" />
                                                    )}
                                                    <span>{division}</span>
                                                </Button>

                                                {selectedDivision ===
                                                    division && (
                                                    <div className="ms-3 mt-2">
                                                        {processesByDivision[
                                                            division
                                                        ]?.length > 0 ? (
                                                            processesByDivision[
                                                                division
                                                            ].map((process) => (
                                                                <Button
                                                                    key={
                                                                        process.id
                                                                    }
                                                                    variant={
                                                                        selectedProcess?.id ===
                                                                        process.id
                                                                            ? "info"
                                                                            : "outline-info"
                                                                    }
                                                                    size="sm"
                                                                    className="text-start w-100 mb-1 rounded d-flex align-items-center"
                                                                    onClick={() =>
                                                                        loadDeployment(
                                                                            process.id,
                                                                        )
                                                                    }
                                                                    style={{
                                                                        padding:
                                                                            "0.25rem 0.5rem",
                                                                    }}
                                                                >
                                                                    <FaProjectDiagram
                                                                        className="me-2"
                                                                        style={{
                                                                            fontSize:
                                                                                "0.8rem",
                                                                        }}
                                                                    />
                                                                    <div className="d-flex justify-content-between align-items-center w-100">
                                                                        <small
                                                                            className="text-truncate"
                                                                            style={{
                                                                                maxWidth:
                                                                                    "140px",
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
                                                                            bg={
                                                                                selectedProcess?.id ===
                                                                                process.id
                                                                                    ? "light"
                                                                                    : "secondary"
                                                                            }
                                                                            pill
                                                                            className="ms-1"
                                                                            text={
                                                                                selectedProcess?.id ===
                                                                                process.id
                                                                                    ? "dark"
                                                                                    : "white"
                                                                            }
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
                                                            <div className="text-muted small py-2 px-3 bg-light rounded d-flex align-items-center">
                                                                <FaInfoCircle className="me-2" />
                                                                No processes in
                                                                this division
                                                            </div>
                                                        )}
                                                    </div>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Quick help section */}
                                <div className="mt-4 p-2 border-top">
                                    <h6 className="mt-2 mb-2 text-muted">
                                        Quick Help
                                    </h6>
                                    <ul className="small ps-3">
                                        <li>Click on a division to expand</li>
                                        <li>Select a process to load it</li>
                                        <li>
                                            After loading, you can edit the
                                            process
                                        </li>
                                        <li>
                                            Remember to deploy after making
                                            changes
                                        </li>
                                    </ul>
                                </div>
                            </div>
                        )}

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
                        </div>
                    </div>
                </div>
            </Card.Body>
            {/* Status footer */}
            <Card.Footer className="d-flex justify-content-between align-items-center py-2 bg-light">
                <div className="d-flex align-items-center">
                    <small className="text-muted me-3">
                        {selectedProcess ? (
                            <>
                                <FaProjectDiagram className="me-1" />
                                Current Process:{" "}
                                <strong>
                                    {selectedProcess.name ||
                                        selectedProcess.key}
                                </strong>{" "}
                                (v{selectedProcess.version})
                            </>
                        ) : (
                            <>
                                <FaInfoCircle className="me-1" />
                                No process selected
                            </>
                        )}
                    </small>
                </div>
                <div>
                    <small className="text-muted">
                        {isLoading ? (
                            <span className="text-primary">
                                <Spinner
                                    animation="border"
                                    size="sm"
                                    className="me-1"
                                />
                                Loading...
                            </span>
                        ) : (
                            <span className="text-success">
                                <FaInfoCircle className="me-1" />
                                Ready
                            </span>
                        )}
                    </small>
                </div>
            </Card.Footer>

            {/* New Process Modal */}
            <Modal
                show={showNewProcessModal}
                onHide={() => setShowNewProcessModal(false)}
            >
                <Modal.Header closeButton>
                    <Modal.Title>Create New Process</Modal.Title>
                </Modal.Header>
                <Modal.Body>
                    <Form>
                        <Form.Group className="mb-3">
                            <Form.Label>Division</Form.Label>
                            <Form.Select
                                value={newProcessData.division}
                                onChange={(e) =>
                                    setNewProcessData({
                                        ...newProcessData,
                                        division: e.target.value,
                                    })
                                }
                                required
                            >
                                <option value="">Select a division</option>
                                {divisions.map((div) => (
                                    <option key={div} value={div}>
                                        {div}
                                    </option>
                                ))}
                            </Form.Select>
                            <Form.Text className="text-muted">
                                Or enter a new division name
                            </Form.Text>
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Division Name (if new)</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Enter new division name"
                                onChange={(e) => {
                                    if (
                                        !divisions.includes(e.target.value) &&
                                        e.target.value.trim() !== ""
                                    ) {
                                        setNewProcessData({
                                            ...newProcessData,
                                            division: e.target.value,
                                        });
                                    }
                                }}
                            />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Process Name</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Enter process name"
                                value={newProcessData.processName}
                                onChange={(e) =>
                                    setNewProcessData({
                                        ...newProcessData,
                                        processName: e.target.value,
                                    })
                                }
                                required
                            />
                        </Form.Group>

                        <Form.Group className="mb-3">
                            <Form.Label>Process ID (optional)</Form.Label>
                            <Form.Control
                                type="text"
                                placeholder="Leave blank for auto-generated ID"
                                value={newProcessData.processId}
                                onChange={(e) =>
                                    setNewProcessData({
                                        ...newProcessData,
                                        processId: e.target.value,
                                    })
                                }
                            />
                            <Form.Text className="text-muted">
                                If not provided, will be generated from division
                                and process name
                            </Form.Text>
                        </Form.Group>
                    </Form>
                </Modal.Body>
                <Modal.Footer>
                    <Button
                        variant="secondary"
                        onClick={() => setShowNewProcessModal(false)}
                    >
                        Cancel
                    </Button>
                    <Button variant="primary" onClick={handleNewProcessSubmit}>
                        Create Process
                    </Button>
                </Modal.Footer>
            </Modal>
        </Card>
    );
};

export default MainModeller;
