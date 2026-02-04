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

import { ProcessDefinition, BpmnModelerConfig } from "./typesModeler";

import "bpmn-js/dist/assets/diagram-js.css";
import "bpmn-js/dist/assets/bpmn-js.css";
import "bpmn-js/dist/assets/bpmn-font/css/bpmn-embedded.css";
import "bpmn-js-token-simulation/assets/css/bpmn-js-token-simulation.css";
import "@bpmn-io/properties-panel/dist/assets/properties-panel.css";

export class BpmnModelerUtils {
    private config: BpmnModelerConfig;

    constructor(config: BpmnModelerConfig) {
        this.config = config;
    }

    initializeModeler(
        canvasRef: React.RefObject<HTMLDivElement>,
        propertiesPanelRef: React.RefObject<HTMLDivElement>,
    ): BpmnModeler {
        return new BpmnModeler({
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
    }

    async openDiagram(modeler: BpmnModeler, xml: string): Promise<void> {
        try {
            if (!xml || typeof xml !== "string") {
                throw new Error("Invalid BPMN XML");
            }

            if (
                !xml.includes(
                    'xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL"',
                )
            ) {
                xml = xml.replace(
                    /<bpmn:definitions/g,
                    '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" ' +
                        'xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" ' +
                        'xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" ' +
                        'xmlns:di="http://www.omg.org/spec/DD/20100524/DI" ' +
                        'xmlns:camunda="http://camunda.org/schema/1.0/bpmn"',
                );
            }

            const { warnings } = await modeler.importXML(xml);

            if (warnings?.length) {
                console.warn("Warnings during import:", warnings);
            }

            modeler.get("canvas").zoom("fit-viewport");
        } catch (err) {
            console.error("Error importing BPMN XML:", err);
            throw err;
        }
    }

    downloadDiagram(modeler: BpmnModeler): void {
        if (!modeler) return;

        modeler.saveXML({ format: true }).then(({ xml }: { xml: string }) => {
            download(xml, this.config.fileName, "application/xml");
        });
    }

    async deployDiagram(modeler: BpmnModeler): Promise<any> {
        if (!modeler) return;

        const modeling = modeler.get("modeling");
        const elementRegistry = modeler.get("elementRegistry");

        // Ambil root process
        const processElement = elementRegistry
            .getAll()
            .find((el: any) => el.type === "bpmn:Process");

        // Tambahkan TTL kalau belum ada
        if (
            processElement &&
            !processElement.businessObject.historyTimeToLive
        ) {
            modeling.updateProperties(processElement, {
                historyTimeToLive: "180", // TTL dalam hari
            });
        }

        // Export XML setelah update TTL
        const { xml } = await modeler.saveXML({ format: true });

        const deploymentData = new FormData();
        deploymentData.append("deployment-name", "BPMN Diagram Deployment");
        deploymentData.append(
            "diagram.bpmn",
            new Blob([xml], { type: "text/xml" }),
            "diagram.bpmn",
        );

        const response = await fetch(
            `${this.config.camundaApiUrl}/deployment/create`,
            {
                method: "POST",
                body: deploymentData,
                headers: {
                    Authorization: "Basic " + btoa(this.config.credentials),
                },
            },
        );

        if (!response.ok) {
            const errorText = await response.text();
            throw new Error(
                `Deployment gagal! Status: ${response.status}\n${errorText}`,
            );
        }

        return await response.json();
    }

    async fetchDeployments(
        selectedDivision?: string | null,
    ): Promise<ProcessDefinition[]> {
        const response = await fetch(
            `${this.config.camundaApiUrl}/process-definition`,
            {
                headers: {
                    Authorization: "Basic " + btoa(this.config.credentials),
                },
            },
        );

        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        let data: ProcessDefinition[] = await response.json();

        // Filter by division if selected
        if (selectedDivision) {
            data = data.filter(
                (deployment) =>
                    deployment.key.split(".")[0] === selectedDivision,
            );
        }

        // Group and get latest versions
        const processGroups: Record<string, ProcessDefinition> = {};
        data.forEach((deployment) => {
            const processKey = deployment.key;
            if (
                !processGroups[processKey] ||
                deployment.version > processGroups[processKey].version
            ) {
                processGroups[processKey] = deployment;
            }
        });

        return Object.values(processGroups).sort((a, b) =>
            a.key.localeCompare(b.key),
        );
    }

    async fetchDivisions(): Promise<string[]> {
        const response = await fetch(
            `${this.config.camundaApiUrl}/process-definition`,
            {
                headers: {
                    Authorization: "Basic " + btoa(this.config.credentials),
                },
            },
        );

        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        const data: ProcessDefinition[] = await response.json();
        return [...new Set(data.map((item) => item.key.split(".")[0]))].sort();
    }

    async getUserTasksFromCamunda(processDefinitionId: string): Promise<any[]> {
        const response = await fetch(
            `${this.config.camundaApiUrl}/process-definition/${processDefinitionId}/xml`,
            {
                headers: {
                    Authorization: "Basic " + btoa(this.config.credentials),
                },
            },
        );

        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        const data = await response.json();
        const bpmnXml = data.bpmn20Xml;

        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(bpmnXml, "text/xml");

        const userTasks = Array.from(
            xmlDoc.getElementsByTagName("bpmn:userTask"),
        ).map((task) => {
            const id = task.getAttribute("id") || "unknown";
            const name = task.getAttribute("name") || "Unnamed Task";

            return {
                task_def_key: id.replace(/_/g, "_"), // asumsi id-nya sudah pakai titik, kalau belum bisa replace _
                task_def_name: name,
            };
        });

        // Ambil base prefix (divisi.namaproses) dari salah satu task
        const taskPrefix =
            userTasks[0]?.task_def_key?.split(".").slice(0, 2).join(".") ||
            "Unknown.Start";

        // Tambahkan satu entry start event
        const startEvent = {
            task_def_key: taskPrefix,
            task_def_name: "Start Event",
        };

        return [...userTasks, startEvent];
    }

    // Add this method to the BpmnModelerUtils class in utilsModeler.tsx

    async getStartEventFromCamunda(processDefinitionId: string): Promise<any> {
        const response = await fetch(
            `${this.config.camundaApiUrl}/process-definition/${processDefinitionId}/xml`,
            {
                headers: {
                    Authorization: "Basic " + btoa(this.config.credentials),
                },
            },
        );

        if (!response.ok) {
            throw new Error(`HTTP error! Status: ${response.status}`);
        }

        const data = await response.json();
        const bpmnXml = data.bpmn20Xml;

        // Parse XML to get start event
        const parser = new DOMParser();
        const xmlDoc = parser.parseFromString(bpmnXml, "text/xml");

        // Get process definition details
        const processElement =
            xmlDoc.getElementsByTagName("bpmn:process")[0] ||
            xmlDoc.getElementsByTagName("process")[0];

        if (!processElement) {
            return null;
        }

        const processDefKey = processElement.getAttribute("id");
        const processDefName = processElement.getAttribute("name");

        // Find start event
        const startEventElements = Array.from(
            xmlDoc.getElementsByTagName("bpmn:startEvent") ||
                xmlDoc.getElementsByTagName("startEvent"),
        );

        if (startEventElements.length === 0) {
            return null;
        }

        // Get the first start event (most processes have only one)
        const startEvent = startEventElements[0];

        return {
            process_def_key: processDefKey,
            process_def_name: processDefName,
            start_event_id: startEvent.getAttribute("id"),
            start_event_name:
                startEvent.getAttribute("name") || "Start Process",
        };
    }
}
