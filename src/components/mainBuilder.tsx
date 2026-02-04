import React, { useState, useEffect } from "react";
import { Card, Row, Col, Badge, Alert, Spinner, Button, Toast, ToastContainer } from "react-bootstrap";
import { Form } from "@formio/react";
import ReactJson from "@microlink/react-json-view";
import useFormBuilder from "../utils/utilsBuilder";
import { createEmptyFormSchema } from "../utils/typesBuilder";
import { BpmnModelerUtils } from "../utils/utilsModeler";
import { motion } from "framer-motion";

interface MainBuilderProps {
    selectedProcessId?: string | null;
}

const MODELER_CONFIG = {
    camundaApiUrl: "https://mirorim.ddns.net:6789/api/engine-rest",
    credentials: "demo:demo",
};

const MainBuilder: React.FC<MainBuilderProps> = ({ selectedProcessId }) => {
    const modelerUtils = new BpmnModelerUtils(MODELER_CONFIG);

    const {
        userTasks,
        selectedUserTask,
        fetchUserTaskSchema,
        builderRef,
        schema,
        setSchema,
        setUserTasks,
        saveFormSchema,
    } = useFormBuilder();

    const [isLoadingUserTasks, setIsLoadingUserTasks] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [saveStatus, setSaveStatus] = useState<'idle' | 'success' | 'error'>('idle');
    const [currentTaskKey, setCurrentTaskKey] = useState<string>("");
    const [showToast, setShowToast] = useState(false);
    const [toastMessage, setToastMessage] = useState({ title: "", message: "", variant: "success" });
    const [formValid, setFormValid] = useState(true);
    const [lastSavedTimestamp, setLastSavedTimestamp] = useState<string | null>(null);

    // Animation variants for smooth transitions
    const containerVariants = {
        hidden: { opacity: 0 },
        visible: { opacity: 1, transition: { duration: 0.3 } }
    };

    // Save button animation variants
    const saveButtonVariants = {
        idle: { scale: 1 },
        saving: { scale: 1 },
        success: { scale: [1, 1.1, 1], backgroundColor: "#28a745", transition: { duration: 0.5 } },
        error: { scale: [1, 1.1, 1], backgroundColor: "#dc3545", transition: { duration: 0.5 } }
    };

    useEffect(() => {
        const loadUserTasks = async () => {
            if (!selectedProcessId) {
                setUserTasks([]);
                return;
            }

            setIsLoadingUserTasks(true);
            setError(null);

            try {
                const camundaTasks = await modelerUtils.getUserTasksFromCamunda(selectedProcessId);
                setUserTasks(camundaTasks);
            } catch (error) {
                console.error("Error loading user tasks:", error);
                setError("Failed to load user tasks");
                showNotification("Error", "Failed to load user tasks. Please try again later.", "danger");
                setUserTasks([]);
            } finally {
                setIsLoadingUserTasks(false);
            }
        };

        loadUserTasks();
    }, [selectedProcessId, setUserTasks]);

    // Reset save status after animation completes
    useEffect(() => {
        if (saveStatus !== 'idle') {
            const timer = setTimeout(() => {
                setSaveStatus('idle');
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [saveStatus]);

    const showNotification = (title: string, message: string, variant: string = "success") => {
        setToastMessage({ title, message, variant });
        setShowToast(true);
    };

    const handleTaskSelect = async (taskKey: string) => {
        if (!selectedProcessId) return;
        if (isSaving) return; // Prevent changing tasks while saving

        // Store the current task key
        setCurrentTaskKey(taskKey);

        try {
            // Provide immediate feedback
            showNotification("Loading", "Loading task form schema...", "info");
            
            const result = await fetchUserTaskSchema(taskKey, selectedProcessId);

            if (!result.schema || Object.keys(result.schema).length === 0) {
                setSchema(createEmptyFormSchema());
                showNotification("Info", "No existing form found. Creating a new form.", "info");
            } else {
                setSchema(result.schema);
                showNotification("Success", "Form loaded successfully", "success");
                // If there's timestamp data, show it
                if (result.lastModified) {
                    setLastSavedTimestamp(result.lastModified);
                }
            }
            setFormValid(true); // Reset validation state
        } catch (error) {
            console.error("Error loading task schema:", error);
            setError("Failed to load task form schema");
            showNotification("Error", "Failed to load form schema", "danger");
            setSchema(createEmptyFormSchema());
        }
    };

    const validateForm = () => {
        // Basic validation - ensure we have at least one component
        if (!schema || !schema.components || schema.components.length === 0) {
            setFormValid(false);
            showNotification("Validation Error", "Form must have at least one component", "warning");
            return false;
        }
        
        // Check if all components have keys and labels
        const invalidComponents = schema.components.filter(
            c => !c.key || !c.label || c.key.trim() === '' || c.label.trim() === ''
        );
        
        if (invalidComponents.length > 0) {
            setFormValid(false);
            showNotification("Validation Error", "All components must have valid keys and labels", "warning");
            return false;
        }
        
        return true;
    };

    const formatTimestamp = (timestamp: string): string => {
        const date = new Date(timestamp);
        return new Intl.DateTimeFormat('default', {
            day: '2-digit',
            month: 'short',
            year: 'numeric',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit'
        }).format(date);
    };

    const handleSaveForm = async () => {
        if (!selectedProcessId || !currentTaskKey) {
            setError("No process or task selected");
            showNotification("Error", "No process or task selected", "danger");
            return;
        }

        // Validate form before saving
        if (!validateForm()) {
            setSaveStatus('error');
            return;
        }

        setIsSaving(true);
        setSaveStatus('saving');
        showNotification("Saving", "Saving form schema...", "info");
        
        try {
            const result = await saveFormSchema(
                selectedProcessId,
                currentTaskKey,
                schema,
            );

            // Handle success response
            console.log("Form schema saved successfully:", result);
            setSaveStatus('success');
            
            // Update timestamp
            const timestamp = new Date().toISOString();
            setLastSavedTimestamp(timestamp);
            
            showNotification("Success", "Form schema saved successfully!", "success");

            // Refresh tasks
            const updatedTasks = await modelerUtils.getUserTasksFromCamunda(selectedProcessId);
            setUserTasks(updatedTasks);
        } catch (error) {
            console.error("Error saving form:", error);
            setError("Failed to save form");
            setSaveStatus('error');
            showNotification("Error", "Failed to save form schema", "danger");
        } finally {
            setIsSaving(false);
        }
    };

    const getSaveButtonLabel = () => {
        if (isSaving) return "Saving...";
        switch (saveStatus) {
            case 'success': return "Saved Successfully!";
            case 'error': return "Save Failed!";
            default: return "Save Form";
        }
    };

    const getSaveButtonIcon = () => {
        if (isSaving) {
            return <Spinner animation="border" size="sm" className="me-2" />;
        }
        
        switch (saveStatus) {
            case 'success': return <i className="bi bi-check-circle-fill me-2"></i>;
            case 'error': return <i className="bi bi-exclamation-circle-fill me-2"></i>;
            default: return <i className="bi bi-save me-2"></i>;
        }
    };

    return (
        <motion.div
            initial="hidden"
            animate="visible"
            variants={containerVariants}
        >
            <Card className="shadow-sm mt-4">
                <Card.Header className="bg-primary text-white d-flex justify-content-between align-items-center">
                    <div>
                        <h4 className="mb-0">Dynamic Form Builder</h4>
                        <small className="text-white-50">
                            {selectedProcessId || "No process selected"}
                        </small>
                    </div>
                    <Badge bg="light" text="dark">
                        {selectedProcessId ? selectedProcessId.split(':')[0] : "No process selected"}
                    </Badge>
                </Card.Header>

                <Card.Body className="p-4">
                    {error && (
                        <Alert
                            variant="danger"
                            className="mb-4"
                            onClose={() => setError(null)}
                            dismissible
                        >
                            {error}
                        </Alert>
                    )}

                    <Row>
                        {/* Form Builder Section */}
                        <Col lg={8}>
                            <Card className="mb-4 border-0 shadow-sm">
                                <Card.Header className="bg-light d-flex justify-content-between align-items-center">
                                    <h5 className="mb-0 text-primary">
                                        Form Components
                                        <small className="text-muted ms-2">
                                            (Drag & Configure)
                                        </small>
                                    </h5>
                                    <div className="d-flex align-items-center">
                                        {!formValid && (
                                            <Badge bg="warning" className="me-2">
                                                Form has validation errors
                                            </Badge>
                                        )}
                                        
                                        {lastSavedTimestamp && (
                                            <small className="text-muted me-3">
                                                Last saved: {formatTimestamp(lastSavedTimestamp)}
                                            </small>
                                        )}
                                        
                                        <motion.button
                                            variants={saveButtonVariants}
                                            animate={isSaving ? 'saving' : saveStatus}
                                            className={`btn btn-${
                                                saveStatus === 'success' ? 'success' : 
                                                saveStatus === 'error' ? 'danger' : 'primary'
                                            } btn-sm rounded-pill px-3`}
                                            onClick={handleSaveForm}
                                            disabled={isSaving || !currentTaskKey}
                                        >
                                            {getSaveButtonIcon()}
                                            {getSaveButtonLabel()}
                                        </motion.button>
                                    </div>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    <div className="form-builder-container p-3">
                                        <div ref={builderRef} className="mt-3" />
                                    </div>
                                </Card.Body>
                                {saveStatus === 'success' && (
                                    <div className="save-success-indicator bg-success text-white p-2 text-center">
                                        <i className="bi bi-check-circle me-2"></i>
                                        Form successfully saved to {currentTaskKey}
                                    </div>
                                )}
                                {saveStatus === 'error' && (
                                    <div className="save-error-indicator bg-danger text-white p-2 text-center">
                                        <i className="bi bi-x-circle me-2"></i>
                                        Failed to save form. Please try again.
                                    </div>
                                )}
                            </Card>
                        </Col>

                        {/* Configuration Section */}
                        <Col lg={4}>
                            {/* Tasks Selection */}
                            {selectedProcessId && (
                                <Card className="mb-3 border-0 shadow-sm">
                                    <Card.Header className="bg-light">
                                        <h6 className="mb-0">User Tasks</h6>
                                    </Card.Header>
                                    <Card.Body>
                                        {isLoadingUserTasks ? (
                                            <div className="text-center p-4">
                                                <Spinner
                                                    animation="border"
                                                    variant="primary"
                                                />
                                                <p className="mt-3 mb-0">
                                                    Loading user tasks...
                                                </p>
                                            </div>
                                        ) : (
                                            <>
                                                <div className="mb-3">
                                                    <select
                                                        className="form-select form-select-lg"
                                                        value={currentTaskKey}
                                                        onChange={(e) =>
                                                            handleTaskSelect(
                                                                e.target.value,
                                                            )
                                                        }
                                                        disabled={
                                                            userTasks.length === 0 || isSaving
                                                        }
                                                    >
                                                        <option value="">
                                                            -- Select a User Task --
                                                        </option>
                                                        {userTasks.map((task) => (
                                                            <option
                                                                key={task.task_def_key}
                                                                value={
                                                                    task.task_def_key
                                                                }
                                                            >
                                                                {task.task_def_name ||
                                                                    task.task_def_key}
                                                            </option>
                                                        ))}
                                                    </select>
                                                </div>

                                                {currentTaskKey && (
                                                    <div className="mb-3">
                                                        <Badge bg="info" className="px-3 py-2">
                                                            {currentTaskKey}
                                                        </Badge>
                                                    </div>
                                                )}

                                                {userTasks.length === 0 &&
                                                    !isLoadingUserTasks && (
                                                        <Alert variant="info">
                                                            No user tasks found in
                                                            this process
                                                        </Alert>
                                                    )}
                                            </>
                                        )}
                                    </Card.Body>
                                </Card>
                            )}

                            {/* Form Preview */}
                            <Card className="border-0 shadow-sm mb-3">
                                <Card.Header className="bg-light d-flex justify-content-between align-items-center">
                                    <h6 className="mb-0">Form Preview</h6>
                                    <Badge bg="info" pill>
                                        Live Preview
                                    </Badge>
                                </Card.Header>
                                <Card.Body>
                                    <div className="form-preview-container p-2 border rounded">
                                        <Form form={schema} />
                                    </div>
                                </Card.Body>
                            </Card>

                            {/* JSON Schema Viewer */}
                            <Card className="border-0 shadow-sm">
                                <Card.Header className="bg-light d-flex justify-content-between align-items-center">
                                    <h6 className="mb-0">Form JSON Schema</h6>
                                    <Badge bg="success" pill>
                                        Editable
                                    </Badge>
                                </Card.Header>
                                <Card.Body className="p-0">
                                    <div className="json-editor-container" style={{ maxHeight: "400px", overflow: "auto" }}>
                                        <ReactJson
                                            src={schema}
                                            name={null}
                                            collapsed={2}
                                            theme="monokai"
                                            style={{
                                                borderRadius: "4px",
                                                padding: "10px",
                                            }}
                                            onEdit={(edit) => {
                                                setSchema(edit.updated_src);
                                            }}
                                            onAdd={(add) => {
                                                setSchema(add.updated_src);
                                            }}
                                            onDelete={(del) => {
                                                setSchema(del.updated_src);
                                            }}
                                        />
                                    </div>
                                </Card.Body>
                            </Card>
                        </Col>
                    </Row>
                </Card.Body>
            </Card>

            {/* Toast Notifications */}
            <ToastContainer position="top-end" className="p-3" style={{ zIndex: 1050 }}>
                <Toast 
                    show={showToast} 
                    onClose={() => setShowToast(false)} 
                    delay={3000} 
                    autohide 
                    bg={toastMessage.variant}
                >
                    <Toast.Header closeButton>
                        <strong className="me-auto">{toastMessage.title}</strong>
                    </Toast.Header>
                    <Toast.Body className={toastMessage.variant === 'danger' ? 'text-white' : ''}>
                        {toastMessage.message}
                    </Toast.Body>
                </Toast>
            </ToastContainer>
        </motion.div>
    );
};

export default MainBuilder;