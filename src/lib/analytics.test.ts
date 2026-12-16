import {describe,it,expect} from "vitest";import {sanitizeAnalyticsProps} from "./analytics";
describe("analytics privacy",()=>{it("drops personal fields",()=>{expect(sanitizeAnalyticsProps({job_slug:"x",email:"a@b.c",name:"N",keyword:"nursing",category:"health"})).toEqual({job_slug:"x",category:"health"})})});
