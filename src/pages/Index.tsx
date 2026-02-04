import React, { useState } from 'react';
import { Container } from 'react-bootstrap';
import MainBuilder from "../components/mainBuilder";
import MainModeller from "../components/mainModeler";
import { ProcessDefinition } from '../utils/typesModeler';

interface MainBuilderProps {
    selectedProcessId?: string | null;
    selectedProcessDefinition?: ProcessDefinition | null;
}

const Index = () => {
    const [selectedProcess, setSelectedProcess] = useState<ProcessDefinition | null>(null);

    const handleProcessSelect = (processDefinition: ProcessDefinition) => {
        setSelectedProcess(processDefinition);
    };

    console.log("selectedProcess:", selectedProcess);

    return (
        <Container fluid className="p-4 bg-light">
            <div className="text-center mb-5">
                <h1 className="display-5 fw-bold text-primary">
                    Process & Form Builder
                </h1>
                <p className="lead text-muted">
                    Design, build, and deploy BPMN processes and forms seamlessly
                </p>
            </div>
            <MainModeller onProcessSelect={handleProcessSelect} />
            <MainBuilder 
                selectedProcessId={selectedProcess || null}
            />
        </Container>
    )
};

export default Index;