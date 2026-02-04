import { useState, useEffect, useRef } from "react";
import { Card } from "react-bootstrap";
import ReactJson from "@microlink/react-json-view";
import { Form, Formio } from "@formio/react";
import { FormBuilder as FormioFormBuilder } from "@formio/js";
import "../styles/Builder.css";

const Builder = () => {
    const [schema, setSchema] = useState({
        display: "form",
        components: [
            {
                type: "textfield",
                key: "name",
                label: "Name",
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
    });

    const builderRef = useRef<HTMLDivElement | null>(null);
    const formBuilderInstance = useRef<any>(null);

    useEffect(() => {
        if (builderRef.current) {
            // Destroy existing instance before creating a new one
            if (formBuilderInstance.current) {
                formBuilderInstance.current.instance.destroy();
            }

            // Initialize FormBuilder
            formBuilderInstance.current = new FormioFormBuilder(
                builderRef.current,
                schema,
                {
                    builder: {
                        basic: {
                            default: true,
                        },
                        advanced: {
                            default: true,
                        },
                        layout: {
                            default: true,
                        },
                    },
                }
            );

            // Capture form schema changes
            formBuilderInstance.current.instance.on("change", () => {
                const updatedSchema = formBuilderInstance.current.instance.schema;
                setSchema(updatedSchema);
            });
        }

        return () => {
            if (formBuilderInstance.current) {
                formBuilderInstance.current.instance.destroy();
            }
        };
    }, []);

    return (
        <>
            <div ref={builderRef} />
            <Card className="my-4">
                <Card.Body>
                    <Card.Title className="text-center">As JSON Schema</Card.Title>
                    <ReactJson src={schema} name={null} collapsed={false} />
                </Card.Body>
            </Card>
            <Card className="my-4">
                <Card.Body>
                    <Card.Title className="text-center">As Rendered Form</Card.Title>
                    <Form form={schema} />
                </Card.Body>
            </Card>
        </>
    );
};

export default Builder;
